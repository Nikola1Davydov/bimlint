import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { main } from "../src/main.js";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const example = join(repo, "examples", "ifc");

test("examples/ifc: an IFC file checked from the command line gives the expected report", async () => {
  const out = join(mkdtempSync(join(tmpdir(), "bimlint-cli-")), "report.json");
  const code = await main(["check", join(example, "model.ifc"), "-c", join(example, "bimlint.yaml"), "-f", "json", "-o", out]);
  assert.equal(code, 1); // the example has errors
  const expected = JSON.parse(readFileSync(join(example, "expected.report.json"), "utf8"));
  assert.deepEqual(JSON.parse(readFileSync(out, "utf8")), expected);
});

test("a snapshot document works as a model too", async () => {
  const dir = join(repo, "examples", "getting-started");
  const code = await main(["check", join(dir, "model.snapshot.json"), "-c", join(dir, "bimlint.yaml"), "-f", "json", "-o", join(tmpdir(), "gs.json")]);
  assert.equal(code, 1);
});

test("usage and configuration errors exit with 2", async () => {
  assert.equal(await main(["lint"]), 2);
  assert.equal(await main(["check", join(example, "model.ifc"), "-c", join(example, "missing.yaml")]), 2);
  assert.equal(await main(["check", join(example, "model.ifc"), "-f", "xml"]), 2);
});

test("ids: the example's rules as IDS, for a schema", async () => {
  const out = join(mkdtempSync(join(tmpdir(), "bimlint-cli-")), "requirements.ids");
  assert.equal(await main(["ids", "-c", join(example, "bimlint.yaml"), "--schema", "IFC4", "-o", out]), 0);
  const xml = readFileSync(out, "utf8");
  assert.equal((xml.match(/<specification /g) ?? []).length, 21);
  assert.match(xml, /identifier="bund\/door-clear-width"/);
  assert.equal(await main(["ids", "-c", join(example, "bimlint.yaml"), "--schema", "IFC5"]), 2);
});

test("check -f sarif: SARIF with the line of each element in the IFC file", async () => {
  const out = join(mkdtempSync(join(tmpdir(), "bimlint-cli-")), "report.sarif");
  const code = await main(["check", join(example, "model.ifc"), "-c", join(example, "bimlint.yaml"), "--sarif", out, "-f", "json"]);
  assert.equal(code, 1);
  const run = JSON.parse(readFileSync(out, "utf8")).runs[0];
  const ifc = readFileSync(join(example, "model.ifc"), "utf8").split(/\r?\n/);
  for (const r of run.results) {
    const loc = r.locations[0];
    const line = ifc[loc.physicalLocation.region.startLine - 1]!;
    assert.ok(line.includes(`'${loc.logicalLocations[0].fullyQualifiedName}'`), line);
    assert.match(loc.physicalLocation.artifactLocation.uri, /model\.ifc$/);
  }
});

test("init writes a configuration that checks a model, and never overwrites one", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bimlint-cli-"));
  const config = join(dir, "bimlint.yaml");
  assert.equal(await main(["init", "-c", config]), 0);
  assert.equal(await main(["init", "-c", config]), 2);
  const out = join(dir, "report.json");
  const code = await main(["check", join(example, "model.ifc"), "-c", config, "-f", "json", "-o", out]);
  const report = JSON.parse(readFileSync(out, "utf8"));
  assert.equal(report.summary.rulesApplied, 6);
  assert.equal(code, report.summary.errors > 0 ? 1 : 0);
});
