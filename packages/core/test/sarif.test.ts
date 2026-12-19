import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { check, formatSarif } from "../src/index.js";

const examples = join(fileURLToPath(import.meta.url), "..", "..", "..", "..", "..", "examples");

type Json = any;

test("SARIF: one result per diagnostic, with level, fingerprint and the element as location", () => {
  const dir = join(examples, "bundesbau");
  const { report } = check({ config: join(dir, "bimlint.yaml"), snapshot: join(dir, "model.snapshot.json"), today: "2026-12-17" });
  const lines: Record<string, number> = { [report.diagnostics[0]!.element.id]: 7 };
  const log: Json = formatSarif(report, { artifactUri: "model.snapshot.json", lineOf: (id) => lines[id] });
  assert.equal(log.version, "2.1.0");
  const run = log.runs[0];
  assert.equal(run.tool.driver.rules.length, report.rules!.length);
  assert.equal(run.results.length, report.diagnostics.length);

  const d = report.diagnostics[0]!;
  const r = run.results[0];
  assert.equal(r.ruleId, d.rule);
  assert.equal(run.tool.driver.rules[r.ruleIndex].id, d.rule);
  assert.equal(r.level, d.severity === "info" ? "note" : d.severity);
  assert.equal(r.partialFingerprints["bimlint/v1"], d.fingerprint);
  assert.deepEqual(r.locations[0].physicalLocation, { artifactLocation: { uri: "model.snapshot.json" }, region: { startLine: 7 } });
  assert.equal(r.locations[0].logicalLocations[0].fullyQualifiedName, d.element.id);
  // Warnings stay warnings; a rule's source becomes its help link.
  assert.ok(run.results.some((x: Json) => x.level === "warning"));
  assert.ok(run.tool.driver.rules.some((x: Json) => x.helpUri?.startsWith("https://fib-bund.de/")));
});

test("SARIF: suppressed problems are results with a suppression; skipped rules are disabled", () => {
  const dir = join(examples, "getting-started");
  const { report } = check({ config: join(dir, "bimlint.yaml"), snapshot: join(dir, "model.snapshot.json"), today: "2026-12-17" });
  const run: Json = (formatSarif(report) as Json).runs[0];
  const suppressed = run.results.filter((x: Json) => x.suppressions);
  assert.equal(suppressed.length, report.suppressed!.length);
  assert.equal(suppressed[0].suppressions[0].kind, "external");
  assert.ok(!("physicalLocation" in suppressed[0].locations[0]), "no file without an artifact");
  const skipped = report.rules!.filter((r) => !r.applied).map((r) => r.id);
  for (const id of skipped) {
    assert.equal(run.tool.driver.rules.find((x: Json) => x.id === id).defaultConfiguration.enabled, false);
  }
});
