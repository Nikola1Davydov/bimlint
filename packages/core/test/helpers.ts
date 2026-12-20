import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { check } from "../src/index.js";
import type { CheckResult } from "../src/index.js";
import type { Element, IfcSchema } from "../src/model.js";

/** Writes files into a new temporary folder and returns its path. */
export function project(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "bimlint-test-"));
  for (const [name, text] of Object.entries(files)) {
    const path = join(dir, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  return dir;
}

/** A one-file project: the requirements are project requirements (prefix local). */
export function run(
  requirementsYaml: string,
  elements: Element[],
  options: { config?: string; schema?: IfcSchema; today?: string; extra?: Record<string, string>; language?: "en" | "de" } = {},
): CheckResult {
  const dir = project({
    "bimlint.yaml": `bimlint: "0.1"\n${options.config ?? ""}\ninclude: local.requirements.yaml\n`,
    "local.requirements.yaml": `bimlint: "0.1"\nrequirements:\n${requirementsYaml}`,
    ...(options.extra ?? {}),
  });
  return check({
    config: join(dir, "bimlint.yaml"),
    snapshot: { bimlint: "0.1", model: { schema: options.schema ?? "IFC4" }, elements },
    today: options.today ?? "2026-12-17",
    ...(options.language ? { language: options.language } : {}),
  });
}

/** Problems as compact strings: "rule element subject problem". */
export function problems(result: CheckResult): string[] {
  return result.report.diagnostics.map((d) => `${d.rule} ${d.element.id} ${d.subject} ${d.problem}`);
}
