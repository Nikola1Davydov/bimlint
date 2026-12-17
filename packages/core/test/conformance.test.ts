// The examples of the repository are the conformance cases until spec/v0.1/conformance exists (spec 11).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { check } from "../src/index.js";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");

for (const name of ["getting-started", "bundesbau"]) {
  test(`examples/${name} produces its expected report`, () => {
    const dir = join(repo, "examples", name);
    const { report } = check({
      config: join(dir, "bimlint.yaml"),
      snapshot: join(dir, "model.snapshot.json"),
      today: "2026-12-17",
    });
    const expected = JSON.parse(readFileSync(join(dir, "expected.report.json"), "utf8"));
    assert.deepEqual(report, expected);
  });
}
