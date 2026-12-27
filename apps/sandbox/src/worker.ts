// The work runs here, off the page's thread: explain the requirements and build their files, read
// an IFC with web-ifc and check it with the engine.
/// <reference lib="webworker" />

import { describeRequirements, requirementsWorkbook, revitTypeName } from "../../../packages/cli/src/requirements-xlsx.ts";
import type { ConditionView } from "../../../packages/cli/src/requirements-xlsx.ts";
import { formatPropertySets, formatSharedParameters, neededParameters, utf16le } from "../../../packages/cli/src/revit-files.ts";
import { ConfigError, evaluate, exportIds, formatHtml, formatSarif, loadProject, MemoryFs } from "@bimlint/core";
import { configureWebIfc, readIfc } from "@bimlint/ifc";
import type { CheckRequest, CheckResponse, DescribeRequest, DescribeResponse } from "./protocol.ts";

declare const self: DedicatedWorkerGlobalScope;

// Pages without cross-origin isolation (GitHub Pages) have no shared memory: single-threaded web-ifc.
configureWebIfc({ wasmPath: import.meta.env.BASE_URL, singleThread: true });

const post = (message: CheckResponse | DescribeResponse) => self.postMessage(message);
const problemsOf = (e: unknown) => (e instanceof ConfigError ? e.problems : [(e as Error).message]);

self.onmessage = async (event: MessageEvent<CheckRequest | DescribeRequest>) => {
  if (event.data.kind === "describe") describe(event.data);
  else await check(event.data);
};

function describe(request: DescribeRequest): void {
  const { seq } = request;
  try {
    const project = loadProject(request.config, { fs: new MemoryFs(request.files), context: request.context });
    const { parameters } = neededParameters(project);
    const byProperty = new Map(parameters.map((p) => [p.property, p]));
    let ids: Extract<DescribeResponse, { kind: "described" }>["ids"];
    try {
      const out = exportIds(project, { schema: request.schema });
      ids = { xml: out.xml, notCarried: out.notCarried };
    } catch (e) {
      ids = { error: (e as Error).message };
    }
    const requirements = describeRequirements(project, "de").map((r) => {
      const withParameter = (c: ConditionView) => {
        const p = r.applied ? byProperty.get(c.key) : undefined;
        return p ? { ...c, parameter: { name: p.name, type: revitTypeName(p.type, "de"), typeGuessed: p.typeGuessed } } : c;
      };
      return { ...r, where: r.where.map(withParameter), conditions: r.conditions.map(withParameter) };
    });
    post({
      kind: "described",
      seq,
      requirements,
      parameterCount: parameters.length,
      excel: requirementsWorkbook(project, parameters, "de"),
      ids,
      revitParameters: parameters.length ? utf16le(formatSharedParameters(parameters)) : undefined,
      revitPropertySets: formatPropertySets(parameters),
    });
  } catch (e) {
    post({ kind: "describe-failed", seq, problems: problemsOf(e) });
  }
}

async function check(request: CheckRequest): Promise<void> {
  try {
    // The configuration first: a mistake there is found before the model is read.
    let project;
    try {
      project = loadProject(request.config, { fs: new MemoryFs(request.files), context: request.context });
    } catch (e) {
      if (e instanceof ConfigError) return post({ kind: "failed", where: "config", problems: e.problems });
      throw e;
    }

    post({ kind: "progress", step: "ifc" });
    const t0 = performance.now();
    let snapshot;
    try {
      snapshot = await readIfc(new Uint8Array(request.ifc), { fileName: request.fileName });
    } catch (e) {
      return post({ kind: "failed", where: "ifc", problems: [(e as Error).message] });
    }
    const t1 = performance.now();

    post({ kind: "progress", step: "check" });
    const { report, warnings } = evaluate(project, snapshot, { language: "de" });
    const t2 = performance.now();

    const sarif = JSON.stringify(formatSarif(report, { artifactUri: request.fileName }), null, 2);
    const html = formatHtml(report, { language: "de", warnings, date: new Date().toISOString().slice(0, 10) });
    post({ kind: "done", report, warnings, sarif, html, timing: { readMs: t1 - t0, checkMs: t2 - t1 } });
  } catch (e) {
    post({ kind: "failed", where: "internal", problems: problemsOf(e) });
  }
}
