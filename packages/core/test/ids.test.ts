import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, test } from "node:test";
import { exportIds, loadProject } from "../src/index.js";
import { project } from "./helpers.js";

function exportOf(requirementsYaml: string, config = "") {
  const dir = project({
    "bimlint.yaml": `bimlint: "0.1"\n${config}\ninclude: local.requirements.yaml\n`,
    "local.requirements.yaml": `bimlint: "0.1"\nrequirements:\n${requirementsYaml}`,
  });
  return exportIds(loadProject(join(dir, "bimlint.yaml")), { schema: "IFC4" });
}

describe("IDS export", () => {
  test("a property requirement with a unit is written in SI units", () => {
    const r = exportOf(`  - id: w\n    title: Width\n    for: { class: IfcDoor, exactClass: true }\n    require:\n      Pset_DoorCommon.ClearWidth: { min: 800 mm, dataType: IfcPositiveLengthMeasure }\n`);
    assert.deepEqual(r.exported, ["local/w"]);
    assert.match(r.xml, /<name><simpleValue>IFCDOOR<\/simpleValue><\/name>/);
    assert.match(r.xml, /<property dataType="IFCPOSITIVELENGTHMEASURE" cardinality="required">/);
    assert.match(r.xml, /<xs:restriction base="xs:double"><xs:minInclusive value="0.8"\/><\/xs:restriction>/);
  });

  test("subtypes are listed, since an IDS entity facet does not include them", () => {
    const r = exportOf(`  - id: w\n    title: Walls\n    for: { class: IfcWall }\n    require:\n      "@Name": null\n`);
    assert.match(r.xml, /<xs:enumeration value="IFCWALL"\/><xs:enumeration value="IFCWALLELEMENTEDCASE"\/><xs:enumeration value="IFCWALLSTANDARDCASE"\/>/);
  });

  test("partOf, optional, prohibited and prohibited elements", () => {
    const r = exportOf(
      `  - id: a\n    title: A\n    for: { class: IfcDoor, exactClass: true }\n    require:\n      partOf: { class: IfcWall, relation: fills }\n      Pset_X.A: { optional: true, in: [x, y] }\n      Pset_X.B: { prohibited: true }\n` +
        `  - id: b\n    title: B\n    for: { class: IfcBuildingElementProxy, exactClass: true }\n    prohibited: true\n`,
    );
    assert.match(r.xml, /<partOf relation="IFCRELVOIDSELEMENT IFCRELFILLSELEMENT" cardinality="required">/);
    assert.match(r.xml, /<property cardinality="optional">[\s\S]*?<xs:enumeration value="x"\/><xs:enumeration value="y"\/>/);
    assert.match(r.xml, /<property cardinality="prohibited">/);
    assert.match(r.xml, /<applicability minOccurs="0" maxOccurs="0">/);
  });

  test("what IDS cannot carry is listed, not dropped silently", () => {
    const r = exportOf(
      `  - id: u\n    title: U\n    for: { class: IfcSpace }\n    require:\n      "@Name": { unique: true }\n` +
        `  - id: o\n    title: O\n    for:\n      class: IfcSpace\n      where:\n        Pset_X.A: { optional: true }\n    require:\n      "@Name": null\n` +
        `  - id: p\n    title: P\n    for: { class: IfcSpace }\n    when: { discipline: TGA }\n    require:\n      "@Name": null\n`,
      "context:\n  discipline: ARC\n",
    );
    assert.deepEqual(r.exported, ["local/u"]);
    assert.deepEqual(r.notCarried, [
      { rule: "local/u", what: "unique @Name", ruleDropped: false },
      { rule: "local/o", what: "optional or prohibited Pset_X.A in where", ruleDropped: true },
    ]);
  });
});
