// The check runs here, off the page's thread: read the IFC with web-ifc, check it with the engine.
/// <reference lib="webworker" />

import { requirementsWorkbook } from "../../../packages/cli/src/requirements-xlsx.ts";
import { formatPropertySets, formatSharedParameters, neededParameters, utf16le } from "../../../packages/cli/src/revit-files.ts";
import { ConfigError, evaluate, exportIds, formatHtml, formatSarif, loadProject, MemoryFs } from "@bimlint/core";
import type { IfcSchema } from "@bimlint/core";
import { configureWebIfc, readIfc } from "@bimlint/ifc";
import type { CheckRequest, CheckResponse } from "./protocol.ts";

declare const self: DedicatedWorkerGlobalScope;

// Pages without cross-origin isolation (GitHub Pages) have no shared memory: single-threaded web-ifc.
configureWebIfc({ wasmPath: import.meta.env.BASE_URL, singleThread: true });

const post = (message: CheckResponse) => self.postMessage(message);

self.onmessage = async (event: MessageEvent<CheckRequest>) => {
  const request = event.data;
  try {
    const fs = new MemoryFs(request.files);
    // The configuration first: a mistake there is found before the model is read.
    let project;
    try {
      project = loadProject(request.config, { fs, context: request.context });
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
    let ids: Extract<CheckResponse, { kind: "done" }>["ids"];
    try {
      const out = exportIds(project, { schema: snapshot.model.schema as IfcSchema });
      ids = { xml: out.xml, exported: out.exported.length, notCarried: out.notCarried };
    } catch (e) {
      ids = { error: (e as Error).message };
    }
    const { parameters } = neededParameters(project);
    const excel = requirementsWorkbook(project, parameters, "de");
    const revitParameters = parameters.length ? utf16le(formatSharedParameters(parameters)) : undefined;
    const revitPropertySets = formatPropertySets(parameters);
    post({ kind: "done", report, warnings, sarif, html, ids, excel, revitParameters, revitPropertySets, timing: { readMs: t1 - t0, checkMs: t2 - t1 } });
  } catch (e) {
    post({ kind: "failed", where: "internal", problems: [(e as Error).message] });
  }
};
