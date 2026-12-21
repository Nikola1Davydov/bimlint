// A mapping from the Revit IFC exporter's user-defined property sets (spec 7.5).

import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  formatMapping,
  loadProject,
  mappingFromRevitExport,
  parseSharedParameters,
  parseUserDefinedPropertySets,
  parseYaml,
  requiredProperties,
  validateDocument,
} from "../src/index.js";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");

const PSETS = [
  "# User Defined PropertySet Definition File",
  "PropertySet:\tPset_DoorCommon\tT\tIfcDoor,IfcDoorType",
  "\tFireRating\tLabel\tFire Rating",
  "\tAcousticRating\tLabel\tSchallschutz",
  "\tReference\tIdentifier\tType Mark",
  "PropertySet:\tePset_Tür\tI\tIfcDoor",
  "\tAnschlag\tLabel",
  "\tTüröffnungsbreite\tLength\tLichte Breite",
  "PropertySet:\tPset_WallCommon\tT\tIfcWall",
  "\tFireRating\tLabel\tFire Rating",
  "\tIsExternal\tBoolean\ttrue",
  "PropertySet:\tePset_Tür\tT\tIfcDoorType",
  "\tAnschlag\tLabel",
  "\tTüröffnungsbreite\tLength\tBreite",
  "nonsense",
].join("\r\n");

const SHARED = [
  "*PARAM\tGUID\tNAME\tDATATYPE\tDATACATEGORY\tGROUP\tVISIBLE",
  "PARAM\tA1B2C3D4-0000-4000-8000-000000000001\tAnschlag\tTEXT\t\t1\t1",
  "PARAM\ta1b2c3d4-0000-4000-8000-000000000002\tSchallschutz\tTEXT\t\t1\t1",
  "PARAM\ta1b2c3d4-0000-4000-8000-000000000003\tSchallschutz\tTEXT\t\t2\t1",
].join("\n");

test("reads the exporter's file: sets, binding, classes, the parameter or the property's own name", () => {
  const { sets, problems } = parseUserDefinedPropertySets(PSETS);
  assert.equal(sets.length, 4);
  assert.deepEqual(sets[0]!.classes, ["IfcDoor", "IfcDoorType"]);
  assert.equal(sets[0]!.binding, "type");
  assert.equal(sets[1]!.binding, "instance");
  assert.deepEqual(sets[1]!.properties[0], { name: "Anschlag", dataType: "Label", parameter: "Anschlag", line: 7 });
  assert.deepEqual(problems, ["line 15: not a PropertySet line nor a property of one"]);
});

test("a shared parameter by GUID, a built-in one by BuiltInParameter, others by name", () => {
  const result = mappingFromRevitExport(parseUserDefinedPropertySets(PSETS), { shared: parseSharedParameters(SHARED) });
  const by = Object.fromEntries(result.entries.map((e) => [e.property, e]));
  assert.deepEqual(by["ePset_Tür.Anschlag"]!.revit, { guid: "a1b2c3d4-0000-4000-8000-000000000001", name: "Anschlag" });
  assert.deepEqual(by["Pset_DoorCommon.FireRating"]!.revit, { builtin: "DOOR_FIRE_RATING", binding: "type" });
  assert.deepEqual(by["Pset_WallCommon.FireRating"]!.revit, { builtin: "FIRE_RATING", binding: "type" });
  assert.deepEqual(by["Pset_DoorCommon.Reference"]!.revit, { builtin: "ALL_MODEL_TYPE_MARK", binding: "type" });
  // Two shared parameters of one name: no GUID is chosen.
  assert.deepEqual(by["Pset_DoorCommon.AcousticRating"]!.revit, { name: "Schallschutz", binding: "type" });
  assert.match(by["Pset_DoorCommon.AcousticRating"]!.note!, /^confirm: 2 shared parameters/);
  // The same property from two parameters: the first is kept and the conflict reported.
  assert.deepEqual(by["ePset_Tür.Türöffnungsbreite"]!.revit, { name: "Lichte Breite", binding: "instance" });
  assert.equal(result.conflicts.length, 1);
});

test("the document is a valid mapping, names quoted where YAML needs it", () => {
  const result = mappingFromRevitExport(parseUserDefinedPropertySets(PSETS), { shared: parseSharedParameters(SHARED) });
  const text = formatMapping(result, ["test"]);
  const doc = validateDocument<{ mapping: { properties: Record<string, { revit: { name?: string } }> } }>(
    parseYaml(text, "m.yaml"),
    "mapping",
    "m.yaml",
    true,
  );
  assert.equal(doc.mapping.properties["Pset_WallCommon.IsExternal"]!.revit.name, "true");
  assert.equal(Object.keys(doc.mapping.properties).length, result.entries.length);
});

test("with the requirements: asked properties first, the ones the file does not write listed", () => {
  const project = loadProject(join(repo, "examples", "ifc", "bimlint.yaml"));
  const required = requiredProperties(project);
  assert.ok(required.includes("Pset_DoorCommon.FireRating"));
  assert.ok(required.every((p) => p.includes(".") && !p.startsWith("@")));
  const result = mappingFromRevitExport(parseUserDefinedPropertySets(PSETS), { required });
  assert.equal(result.entries[0]!.required, true);
  assert.ok(result.notExported.includes("Pset_WallCommon.LoadBearing"));
  assert.ok(!result.notExported.includes("Pset_DoorCommon.FireRating"));
  assert.match(formatMapping(result), /# Asked by the requirements, not in this file/);
});
