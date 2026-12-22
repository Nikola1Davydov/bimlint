import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, test } from "node:test";
import { check, ConfigError, validateDocument } from "../src/index.js";
import { compilePattern } from "../src/pattern.js";
import { parseQuantity } from "../src/units.js";
import { problems, project, run } from "./helpers.js";

const wall = (id: string, properties: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) =>
  ({ id, class: "IfcWall", properties, ...extra }) as never;

describe("units (spec 5.3)", () => {
  test("converts to SI", () => {
    assert.equal(parseQuantity("900 mm")!.si, 0.9);
    assert.equal(parseQuantity("0.28 W/(m2·K)")!.si, 0.28);
    assert.equal(parseQuantity("2 m²")!.si, 2);
    assert.equal(parseQuantity("3")!.si, 3);
    assert.equal(parseQuantity("abc"), undefined);
    assert.throws(() => parseQuantity("3 furlong"));
  });
});

describe("XSD patterns (spec 5.4)", () => {
  test("match the whole value", () => {
    assert.ok(compilePattern("(F|REI)[0-9]{2,3}").test("REI90"));
    assert.ok(!compilePattern("(F|REI)[0-9]{2,3}").test("xREI90"));
  });
  test("treat ^ and $ as characters, and \\- outside a class as a hyphen", () => {
    assert.ok(compilePattern("a^b$").test("a^b$"));
    assert.ok(compilePattern("A\\-1").test("A-1"));
  });
  test("translate \\s inside a class", () => {
    assert.ok(compilePattern("[^\\s]+").test("EG"));
    assert.ok(!compilePattern("[^\\s]+").test("E G"));
  });
  test("reject what JavaScript cannot express", () => {
    assert.throws(() => compilePattern("[a-z-[aeiou]]"));
    assert.throws(() => compilePattern("\\p{IsBasicLatin}"));
  });
});

describe("requirements", () => {
  test("missing, empty, value and pass", () => {
    const r = run(
      `  - id: fr\n    title: t\n    for: { class: IfcWall }\n    require:\n      Pset_WallCommon.FireRating: [REI30, REI90]\n`,
      [wall("a", { "Pset_WallCommon.FireRating": "REI90" }), wall("b"), wall("c", { "Pset_WallCommon.FireRating": " " }), wall("d", { "Pset_WallCommon.FireRating": "F30" })],
    );
    assert.deepEqual(problems(r), ["local/fr b Pset_WallCommon.FireRating missing", "local/fr c Pset_WallCommon.FireRating empty", "local/fr d Pset_WallCommon.FireRating value"]);
    assert.deepEqual(r.report.diagnostics[2]!.expected, { in: ["REI30", "REI90"] });
  });

  test("literals are typed by the model value (spec 5.1)", () => {
    const r = run(
      `  - id: lb\n    title: t\n    for: { class: IfcWall }\n    require:\n      Pset_WallCommon.LoadBearing: TRUE\n      Pset_WallCommon.Width: 0.24\n`,
      [wall("a", { "Pset_WallCommon.LoadBearing": true, "Pset_WallCommon.Width": 0.2400000001 }), wall("b", { "Pset_WallCommon.LoadBearing": "TRUE", "Pset_WallCommon.Width": "0.24" })],
    );
    // b: text "TRUE" equals the literal TRUE; text "0.24" equals the literal 0.24 as text.
    assert.deepEqual(problems(r), []);
  });

  test("subtypes are included unless exactClass", () => {
    const req = (exact: string) => `  - id: x\n    title: t\n    for: { class: IfcWall${exact} }\n    prohibited: true\n`;
    const els = [{ id: "a", class: "IfcWallStandardCase" }, { id: "b", class: "IfcWall" }] as never[];
    assert.equal(run(req(""), els).report.diagnostics.length, 2);
    assert.equal(run(req(", exactClass: true"), els).report.diagnostics.length, 1);
  });

  test("IFC4X3 has no IfcBuildingElement: a warning, not silence", () => {
    const r = run(`  - id: x\n    title: t\n    for: { class: IfcBuildingElement }\n    prohibited: true\n`, [wall("a")], { schema: "IFC4X3_ADD2" });
    assert.equal(r.report.diagnostics.length, 0);
    assert.match(r.warnings.join("\n"), /IfcBuildingElement is not a class of IFC4X3_ADD2/);
  });

  test("predefinedType USERDEFINED compares the ObjectType", () => {
    const r = run(`  - id: x\n    title: t\n    for: { class: IfcWall, predefinedType: Brandwand }\n    prohibited: true\n`, [
      wall("a", {}, { predefinedType: "USERDEFINED", attributes: { ObjectType: "Brandwand" } }),
      wall("b", {}, { predefinedType: "SOLIDWALL" }),
    ]);
    assert.deepEqual(problems(r), ["local/x a null prohibited-element"]);
  });

  test("optional, prohibited and dataType", () => {
    const r = run(
      `  - id: x\n    title: t\n    for: { class: IfcWall }\n    require:\n      P.Opt: { optional: true, min: 1 }\n      P.Forbidden: { prohibited: true }\n      P.Bool: { dataType: IfcBoolean }\n`,
      [wall("a", { "P.Bool": true }), wall("b", { "P.Opt": 0.5, "P.Forbidden": null, "P.Bool": "yes" }), wall("c", { "P.Opt": "", "P.Bool": { value: true, dataType: "IfcLogical" } })],
    );
    assert.deepEqual(problems(r), ["local/x b P.Opt value", "local/x b P.Forbidden prohibited-property", "local/x b P.Bool data-type", "local/x c P.Bool data-type"]);
  });

  test("units of the constraint against SI values; a wrong quantity is a configuration error", () => {
    const req = (limit: string) => `  - id: w\n    title: t\n    for: { class: IfcDoor }\n    require:\n      "@OverallWidth": { min: ${limit} }\n`;
    const doors = [{ id: "a", class: "IfcDoor", attributes: { OverallWidth: { value: 0.885, unit: "m" } } }] as never[];
    assert.match(run(req("900 mm"), doors).report.diagnostics[0]!.message, /885 mm is below the minimum 900 mm/);
    assert.equal(run(req("88 cm"), doors).report.diagnostics.length, 0);
    assert.throws(() => run(req("1 m2"), doors), ConfigError);
  });

  test("classification and material", () => {
    const r = run(
      `  - id: x\n    title: t\n    for: { class: IfcWall }\n    require:\n      classification: { system: DIN 276, code: { pattern: "3[0-9]{2}" } }\n      material: { pattern: "Beton.*" }\n`,
      [
        wall("a", {}, { classifications: [{ system: "DIN 276", code: "331" }], materials: ["Beton C30/37"] }),
        wall("b", {}, { classifications: [{ system: "Uniclass", code: "EF_25" }], materials: ["Ziegel"] }),
        wall("c", {}, { classifications: [{ system: "DIN 276", code: "999" }, { system: "DIN 276", code: "332" }] }),
      ],
    );
    assert.deepEqual(problems(r), ["local/x b classification missing", "local/x b material value", "local/x c material missing"]);
  });

  test("a mapping's ifc names stand in for the canonical property (spec 7.5)", () => {
    const r = run(
      `  - id: x\n    title: t\n    for: { class: IfcWall }\n    require:\n      Pset_WallCommon.FireRating: null\n`,
      [wall("a", { "Office_Wand.Feuerwiderstand": "F90" }), wall("b")],
      {
        config: "mapping: ./office.mapping.yaml",
        extra: {
          "office.mapping.yaml": `bimlint: "0.1"\nmapping:\n  properties:\n    Pset_WallCommon.FireRating:\n      ifc: [Office_Wand.Feuerwiderstand]\n`,
        },
      },
    );
    assert.deepEqual(problems(r), ["local/x b Pset_WallCommon.FireRating missing"]);
  });
});

describe("partOf", () => {
  const model = [
    { id: "site", class: "IfcSite" },
    { id: "eg", class: "IfcBuildingStorey", partOf: [{ id: "site", relation: "aggregated" }] },
    { id: "zone", class: "IfcZone" },
    { id: "w1", class: "IfcWallStandardCase", partOf: [{ id: "eg", relation: "contained" }] },
    { id: "w2", class: "IfcWall" },
    { id: "r1", class: "IfcSpace", partOf: [{ id: "eg", relation: "aggregated" }, { id: "zone", relation: "group" }] },
    { id: "r2", class: "IfcSpace", partOf: [{ id: "eg", relation: "aggregated" }] },
    { id: "op", class: "IfcOpeningElement", partOf: [{ id: "w1", relation: "aggregated" }] },
    { id: "d1", class: "IfcDoor", partOf: [{ id: "op", relation: "fills" }] },
  ] as never[];

  test("elements on a storey, directly or through a chain", () => {
    const r = run(`  - id: s\n    title: t\n    for: { class: [IfcWall, IfcDoor] }\n    require:\n      partOf: { class: IfcBuildingStorey }\n`, model);
    // d1 fills an opening of w1, which is on the storey.
    assert.deepEqual(problems(r), ["local/s w2 partOf not-part-of"]);
  });

  test("with a relation, only that relation counts", () => {
    const r = run(`  - id: z\n    title: t\n    for: { class: IfcSpace }\n    require:\n      partOf: { class: IfcZone, relation: group }\n`, model);
    assert.deepEqual(problems(r), ["local/z r2 partOf not-part-of"]);
    const d = run(`  - id: z\n    title: t\n    for: { class: IfcDoor }\n    require:\n      partOf: { class: IfcBuildingStorey, relation: contained }\n`, model);
    assert.deepEqual(problems(d), ["local/z d1 partOf not-part-of"]);
  });

  test("contained: a part of an aggregate is where the aggregate is contained", () => {
    // Found by the cross-check with IDS (tools/ids-crosscheck): IFC contains the whole, not its parts.
    const m = [
      ...model,
      { id: "asm", class: "IfcElementAssembly", partOf: [{ id: "eg", relation: "contained" }] },
      { id: "b1", class: "IfcBeam", partOf: [{ id: "asm", relation: "aggregated" }] },
      { id: "sp", class: "IfcSpace", partOf: [{ id: "eg", relation: "aggregated" }] },
      { id: "b2", class: "IfcBeam", partOf: [{ id: "sp", relation: "contained" }] },
    ] as never[];
    const req = (cls: string) => `  - id: c\n    title: t\n    for: { class: IfcBeam }\n    require:\n      partOf: { class: ${cls}, relation: contained }\n`;
    // b2 is contained in a space; the space's place on the storey does not count.
    assert.deepEqual(problems(run(req("IfcBuildingStorey"), m)), ["local/c b2 partOf not-part-of"]);
    assert.deepEqual(problems(run(req("IfcSpace"), m)), ["local/c b1 partOf not-part-of"]);
    // Without a relation, any chain counts: both beams are on the storey.
    const any = `  - id: c\n    title: t\n    for: { class: IfcBeam }\n    require:\n      partOf: { class: IfcBuildingStorey }\n`;
    assert.deepEqual(problems(run(any, m)), []);
  });

  test("as a condition of where", () => {
    const r = run(`  - id: w\n    title: t\n    for:\n      class: IfcWall\n      where:\n        partOf: { class: IfcSite }\n    prohibited: true\n`, model);
    assert.deepEqual(problems(r), ["local/w w1 null prohibited-element"]);
  });
});

describe("unique", () => {
  const spaces = [
    { id: "a", class: "IfcSpace", attributes: { Name: "01.001" } },
    { id: "b", class: "IfcSpace", attributes: { Name: "01.002" } },
    { id: "c", class: "IfcSpace", attributes: { Name: "01.001" } },
    { id: "d", class: "IfcSpace", attributes: { Name: "" } },
    { id: "e", class: "IfcSpace", attributes: { Name: "x" } },
  ] as never[];

  test("every element with a repeated value fails; empty values are not compared", () => {
    const r = run(`  - id: n\n    title: t\n    for: { class: IfcSpace }\n    require:\n      "@Name": { unique: true }\n`, spaces);
    assert.deepEqual(problems(r), ["local/n a @Name duplicate", "local/n c @Name duplicate", "local/n d @Name empty"]);
    assert.match(r.report.diagnostics[0]!.message, /also used by 1 other element\./);
  });

  test("one diagnostic per condition: a value problem wins over duplicate", () => {
    const r = run(`  - id: n\n    title: t\n    for: { class: IfcSpace }\n    require:\n      "@Name": { unique: true, pattern: "[0-9]{2}\\\\.[0-9]{3}" }\n`, [
      ...spaces,
      { id: "f", class: "IfcSpace", attributes: { Name: "x" } },
    ] as never[]);
    assert.deepEqual(problems(r), ["local/n a @Name duplicate", "local/n c @Name duplicate", "local/n d @Name empty", "local/n e @Name value", "local/n f @Name value"]);
  });

  test("elements a rule does not check are not compared", () => {
    const r = run(`  - id: n\n    title: t\n    for: { class: IfcSpace }\n    require:\n      "@Name": { unique: true }\n`, spaces, {
      config: `overrides:\n  - for: { class: IfcSpace, where: { "@Name": "01.001" } }\n    rules: { local/n: off }`,
    });
    assert.deepEqual(problems(r), ["local/n d @Name empty"]);
  });

  test("unique under where is a configuration error", () => {
    assert.throws(() => run(`  - id: n\n    title: t\n    for:\n      class: IfcSpace\n      where: { "@Name": { unique: true } }\n    prohibited: true\n`, spaces), ConfigError);
  });
});

describe("configuration (spec 7)", () => {
  test("severity: requirement, then wildcard, then exact, then overrides", () => {
    const r = run(
      `  - id: a\n    title: t\n    severity: warning\n    for: { class: IfcWall }\n    prohibited: true\n  - id: b\n    title: t\n    for: { class: IfcWall }\n    prohibited: true\n`,
      [wall("w1"), wall("w2", {}, { attributes: { Name: "Temp" } })],
      { config: `rules:\n  local/*: info\n  local/a: error\noverrides:\n  - for: { class: IfcWall, where: { "@Name": Temp } }\n    rules: { local/*: off }` },
    );
    assert.deepEqual(
      r.report.diagnostics.map((d) => `${d.rule} ${d.element.id} ${d.severity}`),
      ["local/a w1 error", "local/b w1 info"],
    );
  });

  test("phases: a range in a custom scheme, and a missing context", () => {
    const dir = project({
      "bimlint.yaml": `bimlint: "0.1"\nextends: [./p]\ncontext: { phase: S2 }\n`,
      "p/profile.yaml": `bimlint: "0.1"\nprofile: { id: p, prefix: p, version: 1.0.0, title: P, phaseScheme: [S0, S1, S2, S3] }\nrequirements:\n  - id: early\n    title: t\n    when: { phase: { to: S1 } }\n    for: { class: IfcWall }\n    prohibited: true\n  - id: late\n    title: t\n    when: { phase: { from: S2 } }\n    for: { class: IfcWall }\n    prohibited: true\n  - id: arc\n    title: t\n    when: { discipline: ARC }\n    for: { class: IfcWall }\n    prohibited: true\n`,
    });
    const snapshot = { bimlint: "0.1" as const, model: { schema: "IFC4" as const }, elements: [wall("w")] };
    const r = check({ config: join(dir, "bimlint.yaml"), snapshot });
    assert.deepEqual(r.report.rules!.map((x) => `${x.id} ${x.applied} ${x.reason ?? ""}`), ["p/early false phase", "p/late true ", "p/arc false discipline"]);
    assert.match(r.warnings.join("\n"), /no discipline/);
    assert.throws(() => check({ config: join(dir, "bimlint.yaml"), snapshot, context: { phase: "LPH3" } }), ConfigError);
  });

  test("exceptions end after until; the baseline suppresses by fingerprint", () => {
    const req = `  - id: x\n    title: t\n    for: { class: IfcWall }\n    prohibited: true\n`;
    const extra = {
      "e.exceptions.yaml": `bimlint: "0.1"\nexceptions:\n  - { rule: local/x, elements: [a], reason: accepted, until: 2026-12-31 }\n`,
    };
    const config = "exceptions: ./e.exceptions.yaml";
    assert.deepEqual(problems(run(req, [wall("a")], { config, extra, today: "2026-12-31" })), []);
    assert.deepEqual(problems(run(req, [wall("a")], { config, extra, today: "2027-01-01" })), ["local/x a null prohibited-element"]);

    const first = run(req, [wall("a"), wall("b")]);
    const baseline = { "b.baseline.json": JSON.stringify({ bimlint: "0.1", fingerprints: first.fingerprints.slice(0, 1) }) };
    const second = run(req, [wall("a"), wall("b")], { config: "baseline: ./b.baseline.json", extra: baseline });
    assert.deepEqual(problems(second), ["local/x b null prohibited-element"]);
    assert.deepEqual(second.report.suppressed, [{ rule: "local/x", element: "a", by: "baseline" }]);
    assert.deepEqual(second.report.rules![0], { id: "local/x", title: "t", severity: "error", applied: true, checked: 2, passed: 0, failed: 1, suppressed: 1 });
  });

  test("errors: an unknown rule, a cycle, a reused prefix, a bad pattern, a registry id", () => {
    const req = `  - id: x\n    title: t\n    for: { class: IfcWall }\n    require: { "@Name": { pattern: "[a" } }\n`;
    assert.throws(() => run(req, [wall("a", {}, { attributes: { Name: "n" } })]), /not a valid XML Schema expression/);
    assert.throws(() => run(req, [], { config: "rules: { local/y: off }" }), /names rule local\/y/);

    const p = (id: string, ext: string) =>
      `bimlint: "0.1"\nprofile: { id: ${id}, prefix: same, version: 1.0.0, title: T }\n${ext}requirements:\n  - { id: r, title: t, for: { class: IfcWall }, prohibited: true }\n`;
    const cycle = project({ "bimlint.yaml": `bimlint: "0.1"\nextends: [./a]\n`, "a/profile.yaml": p("a", "extends: [../b]\n"), "b/profile.yaml": p("b", "extends: [../a]\n") });
    assert.throws(() => check({ config: join(cycle, "bimlint.yaml"), snapshot: { bimlint: "0.1", model: { schema: "IFC4" }, elements: [] } }), /cycle/);
    const twice = project({ "bimlint.yaml": `bimlint: "0.1"\nextends: [./a, ./b]\n`, "a/profile.yaml": p("a", ""), "b/profile.yaml": p("b", "") });
    assert.throws(() => check({ config: join(twice, "bimlint.yaml"), snapshot: { bimlint: "0.1", model: { schema: "IFC4" }, elements: [] } }), /already used/);
    const registry = project({ "bimlint.yaml": `bimlint: "0.1"\nextends: ["@de/client@1"]\n` });
    assert.throws(() => check({ config: join(registry, "bimlint.yaml"), snapshot: { bimlint: "0.1", model: { schema: "IFC4" }, elements: [] } }), /not supported yet/);
  });

  test("YAML rules of spec 2.1 hold in the engine too", () => {
    const dir = project({ "bimlint.yaml": `bimlint: "0.1"\ncontext: &c { phase: LPH3 }\n` });
    assert.throws(() => check({ config: join(dir, "bimlint.yaml"), snapshot: { bimlint: "0.1", model: { schema: "IFC4" }, elements: [] } }), /anchor/);
  });
});

describe("profiles", () => {
  const profileFiles = {
    "profile/profile.yaml": `bimlint: "0.1"
profile: { id: "@test/p", prefix: p, version: 1.0.0, title: T, ifc: [IFC4, IFC4X3_ADD2] }
requirements:
  - id: wall-named
    title: Walls are named
    for: { class: IfcWall }
    require: { "@Name": null }
`,
    "profile/tests/bimlint.yaml": `bimlint: "0.1"\nextends: [..]\n`,
  };
  const wall = [{ id: "w", class: "IfcWall" }];

  test("'..' and '.' are paths to a profile folder (spec 7.1)", () => {
    const dir = project({ ...profileFiles, "profile/bimlint.yaml": `bimlint: "0.1"\nextends: [.]\n` });
    for (const config of ["profile/tests/bimlint.yaml", "profile/bimlint.yaml"]) {
      const r = check({ config: join(dir, config), snapshot: { bimlint: "0.1", model: { schema: "IFC4" }, elements: wall } });
      assert.deepEqual(problems(r), ["p/wall-named w @Name missing"]);
    }
  });

  test("a model in a schema the profile is not written for is warned about (spec 6)", () => {
    const dir = project(profileFiles);
    const config = join(dir, "profile/tests/bimlint.yaml");
    const warnings = (schema: "IFC2X3" | "IFC4" | "IFC4X3_ADD2") =>
      check({ config, snapshot: { bimlint: "0.1", model: { schema }, elements: wall } }).warnings.join("\n");
    assert.match(warnings("IFC2X3"), /@test\/p is written for IFC4, IFC4X3_ADD2, the model is IFC2X3/);
    assert.equal(warnings("IFC4"), "");
    assert.equal(warnings("IFC4X3_ADD2"), "");
  });
});

describe("mapping: how a Revit parameter is named (spec 7.5)", () => {
  const doc = (revit: unknown) => ({ bimlint: "0.1", mapping: { properties: { "Pset_DoorCommon.FireRating": { revit } } } });
  const ok = (revit: unknown) => validateDocument(doc(revit), "mapping", "m.yaml", true);
  const guid = "3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90";

  test("a shared parameter by GUID, a built-in one by BuiltInParameter, others by name", () => {
    ok({ guid });
    ok({ guid, name: "FW_Klasse", binding: "type" });
    ok({ builtin: "DOOR_FIRE_RATING", binding: "type" });
    ok({ name: "U-Wert" });
    ok([{ builtin: "DOOR_FIRE_RATING" }, { guid }, { name: "U-Wert" }]);
  });

  test("GUID and built-in exclude each other; one of the three is needed", () => {
    assert.throws(() => ok({ guid, builtin: "DOOR_FIRE_RATING" }), ConfigError);
    assert.throws(() => ok({ binding: "type" }), ConfigError);
    assert.throws(() => ok({ builtin: "Fire Rating" }), ConfigError);
    assert.throws(() => ok({ guid: "FW_Klasse" }), ConfigError);
    assert.throws(() => ok([]), ConfigError);
    assert.throws(() => ok([{ name: "a" }, { binding: "type" }]), ConfigError);
    assert.throws(() => ok("U-Wert"), ConfigError);
  });
});
