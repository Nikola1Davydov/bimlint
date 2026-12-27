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
import { project } from "./helpers.js";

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
  // Without the notes.
  const by = Object.fromEntries(result.entries.map((e) => [e.property, e.revit.map(({ note: _, ...r }) => r)]));
  // I says only where the set is attached: no binding. Also in a T set: still none.
  assert.deepEqual(by["ePset_Tür.Anschlag"], [{ guid: "a1b2c3d4-0000-4000-8000-000000000001", name: "Anschlag" }]);
  assert.deepEqual(by["Pset_DoorCommon.FireRating"], [{ builtin: "DOOR_FIRE_RATING", binding: "type" }]);
  assert.deepEqual(by["Pset_WallCommon.FireRating"], [{ builtin: "FIRE_RATING", binding: "type" }]);
  assert.deepEqual(by["Pset_DoorCommon.Reference"], [{ builtin: "ALL_MODEL_TYPE_MARK", binding: "type" }]);
  // Two shared parameters of one name: no GUID is chosen.
  assert.deepEqual(by["Pset_DoorCommon.AcousticRating"], [{ name: "Schallschutz", binding: "type" }]);
  const acoustic = result.entries.find((e) => e.property === "Pset_DoorCommon.AcousticRating")!;
  assert.match(acoustic.revit[0]!.note!, /^confirm: 2 shared parameters/);
  // The same property from two parameters: alternatives in the order of the file.
  assert.deepEqual(by["ePset_Tür.Türöffnungsbreite"], [{ name: "Lichte Breite" }, { name: "Breite", binding: "type" }]);
});

const parameters = (lines: string[], shared?: Map<string, string[]>) =>
  mappingFromRevitExport(parseUserDefinedPropertySets(lines.join("\n")), { shared }).entries[0]!.revit;

test("a type parameter in an instance set gets no binding", () => {
  const [r] = parameters(["PropertySet:\tP\tI\tIfcWall", "\tTypeMark\tLabel\tType Mark"]);
  assert.equal(r!.builtin, "ALL_MODEL_TYPE_MARK");
  assert.equal(r!.binding, undefined);
});

test("BuiltInParameter.<name>, as the exporter's file names a built-in parameter", () => {
  assert.deepEqual(parameters(["PropertySet:\tP\tT\tIfcDoor", "\tFR\tLabel\tBuiltInParameter.DOOR_FIRE_RATING"]), [{ builtin: "DOOR_FIRE_RATING", binding: "type" }]);
});

test("Fire Rating: the doors' parameter, the others' one, or both when the set covers both", () => {
  const of = (classes: string) => parameters([`PropertySet:\tP\tT\t${classes}`, "\tFireRating\tLabel\tFire Rating"]).map((r) => r.builtin);
  assert.deepEqual(of("IfcDoor,IfcDoorType"), ["DOOR_FIRE_RATING"]);
  assert.deepEqual(of("IfcWall,IfcSlab"), ["FIRE_RATING"]);
  for (const c of ["IfcDoor,IfcWall", "IfcProduct", "IfcBuildingElement", "IfcBuiltElement", "IfcTypeObject", ""]) {
    assert.deepEqual(of(c), ["DOOR_FIRE_RATING", "FIRE_RATING"], c);
  }
});

test("a name that is neither shared nor in the table: to be confirmed, never claimed to be a project parameter", () => {
  const lines = ["PropertySet:\tP\tI\tIfcSpace", "\tArea\tArea"];
  assert.equal(parameters(lines, new Map([["X", ["g"]]]))[0]!.note, "confirm: built-in, project or family parameter");
  assert.equal(parameters(lines)[0]!.note, "confirm: shared, built-in, project or family parameter");
});

test("sets the format cannot name are reported and left out", () => {
  const { sets, problems } = parseUserDefinedPropertySets("PropertySet:\t1.2 Tür\tI\tIfcDoor\n\ta\tLabel\nPropertySet:\t@x\tI\tIfcDoor\n\tb\tLabel\nPropertySet:\tP\tI\tIfcDoor\n\tc.d\tLabel");
  assert.deepEqual(sets.map((s) => s.name), ["P"]);
  assert.equal(problems.length, 2);
  assert.match(problems[0]!, /line 1: set "1\.2 Tür" is left out/);
});

test("the conditions of overrides are read too", () => {
  const p = loadProject(join(project({ "bimlint.yaml": `
bimlint: "0.1"
requirements:
  - { id: a, title: A, for: { class: IfcWall }, require: { Pset_WallCommon.FireRating: null } }
overrides:
  - for: { class: IfcWall, where: { Pset_WallCommon.Status: TEMPORARY } }
    rules: { local/a: off }
` }), "bimlint.yaml"));
  assert.deepEqual(requiredProperties(p), ["Pset_WallCommon.FireRating", "Pset_WallCommon.Status"]);
});

test("the document is a valid mapping, names quoted where YAML needs it", () => {
  const result = mappingFromRevitExport(parseUserDefinedPropertySets(PSETS), { shared: parseSharedParameters(SHARED) });
  const text = formatMapping(result, ["test"]);
  const doc = validateDocument<{ mapping: { properties: Record<string, { revit: { name?: string } | { name?: string }[] }> } }>(
    parseYaml(text, "m.yaml"),
    "mapping",
    "m.yaml",
    true,
  );
  const of = (p: string) => doc.mapping.properties[p]!.revit;
  assert.equal((of("Pset_WallCommon.IsExternal") as { name?: string }).name, "true");
  assert.deepEqual(of("ePset_Tür.Türöffnungsbreite"), [{ name: "Lichte Breite" }, { name: "Breite", binding: "type" }]);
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
