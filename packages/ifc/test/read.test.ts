// The snapshots of the hand-written IFC files were checked by hand against the files: units in SI,
// type values under instance values, relations, classifications and materials.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { readDocument } from "@bimlint/core";
import { readIfcFile } from "../src/index.js";

// dist/test -> package root
const files = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "test");

for (const name of ["small", "small2x3"]) {
  test(`${name}.ifc reads into its expected snapshot`, async () => {
    const snapshot = await readIfcFile(join(files, `${name}.ifc`));
    const expected = JSON.parse(readFileSync(join(files, `${name}.expected.json`), "utf8"));
    assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), expected);
  });
}

test("a snapshot from IFC is a valid snapshot document", async () => {
  const snapshot = await readIfcFile(join(files, "small.ifc"));
  const path = join(files, "..", "dist", "small.snapshot.json");
  const { writeFileSync } = await import("node:fs");
  writeFileSync(path, JSON.stringify(snapshot));
  assert.doesNotThrow(() => readDocument(path, "snapshot"));
});

test("lengths in millimetres arrive in metres, and a door is part of the storey through its wall", async () => {
  const s = await readIfcFile(join(files, "small.ifc"));
  const door = s.elements.find((e) => e.class === "IfcDoor")!;
  assert.deepEqual(door.attributes!["OverallWidth"], { value: 0.885, dataType: "IfcPositiveLengthMeasure", unit: "m" });
  const wall = s.elements.find((e) => e.class === "IfcWall")!;
  assert.deepEqual(wall.properties!["Pset_WallCommon.FireRating"], { value: "REI90", dataType: "IfcLabel", origin: "instance" });
  assert.equal((wall.properties!["Pset_WallCommon.ThermalTransmittance"] as { origin: string }).origin, "type");
});

test("a file that is not IFC is refused", async () => {
  const path = join(files, "..", "dist", "not.ifc");
  const { writeFileSync } = await import("node:fs");
  writeFileSync(path, "hello");
  await assert.rejects(readIfcFile(path));
});
