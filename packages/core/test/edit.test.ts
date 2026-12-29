import assert from "node:assert/strict";
import { test } from "node:test";
import { ConfigError, loadProject, MemoryFs, putRequirement, removeRequirement, setValue, validateRequirements } from "../src/index.js";

const FILE = `# head
bimlint: "0.1"
requirements:
  # the walls
  - id: wall
    title: Walls   # said by the client
    for: { class: IfcWall }
    require: { Pset_WallCommon.LoadBearing: { dataType: IfcBoolean } }

  - id: door
    title: Doors
    for: { class: IfcDoor }
    require:
      Pset_DoorCommon.FireRating: [T30, T60]   # DIN 4102

# foot
rules: { local/door: warning }
`;
const NEW = { id: "space", title: "Spaces", for: { class: "IfcSpace" }, require: { "@Name": null } };
const load = (text: string) => loadProject("/p/bimlint.yaml", { fs: new MemoryFs({ "/p/bimlint.yaml": text }) });
const problems = (text: string) => {
  try {
    load(text);
    return [];
  } catch (e) {
    assert.ok(e instanceof ConfigError);
    return e.problems;
  }
};

test("putRequirement: a new one goes to the end of the list, the rest keeps every character", () => {
  const out = putRequirement(FILE, NEW);
  const at = FILE.indexOf("\n\n# foot");
  assert.ok(out.startsWith(FILE.slice(0, at)));
  assert.ok(out.endsWith(FILE.slice(at)));
  assert.match(out, /# DIN 4102\n\n  - id: space\n    title: Spaces\n/);
  assert.equal(removeRequirement(out, "space"), FILE);
  const crlf = putRequirement(FILE.replace(/\n/g, "\r\n"), NEW);
  assert.equal(crlf, out.replace(/\n/g, "\r\n"));
});

test("putRequirement: a changed one keeps its place and the comments of what did not change", () => {
  const out = putRequirement(FILE, { id: "wall", title: "Walls", severity: "info", for: { class: "IfcWall" }, require: { "Pset_WallCommon.IsExternal": null } });
  assert.match(out, /# the walls\n  - id: wall\n    title: Walls *# said by the client\n/);
  assert.ok(out.endsWith(FILE.slice(FILE.indexOf("  - id: door"))));
  assert.deepEqual(load(out).rules.map((r) => [r.id, r.requirement.severity]), [["local/wall", "info"], ["local/door", undefined]]);
});

test("putRequirement: one value changes one line", () => {
  const door = { id: "door", title: "Doors", for: { class: "IfcDoor" }, require: { "Pset_DoorCommon.FireRating": ["T30", "T60"] as unknown } };
  const changed = (r: object) => {
    const [a, b] = [FILE.split("\n"), putRequirement(FILE, r as typeof door).split("\n")];
    return b.filter((l) => !a.includes(l));
  };
  assert.deepEqual(changed(door), []);
  assert.deepEqual(changed({ ...door, title: "All doors" }), ["    title: All doors"]);
  assert.deepEqual(changed({ ...door, severity: "info" }), ["    severity: info"]);
  assert.match(putRequirement(FILE, { ...door, severity: "info" }), /title: Doors\n    severity: info\n    for:/);
  assert.deepEqual(changed({ ...door, require: { "Pset_DoorCommon.FireRating": ["T90"] } }).map((l) => l.trim()), ["Pset_DoorCommon.FireRating: [ T90 ] # DIN 4102"]);
  assert.deepEqual(changed({ ...door, require: { "Project.Fire": ["T30", "T60"] } }).map((l) => l.trim()), ["Project.Fire: [ T30, T60 ] # DIN 4102"]);
});

test("setValue: a value in place, or a new one", () => {
  assert.equal(setValue("a: 1 # x\ncontext: { phase: LPH3 }   # now\n", ["context", "phase"], "LPH5"), "a: 1 # x\ncontext: { phase: LPH5 }   # now\n");
  assert.equal(setValue('bimlint: "0.1"\n', ["context", "phase"], "LPH5"), 'bimlint: "0.1"\ncontext: { phase: LPH5 }\n');
});

test("putRequirement: files without a list, or with an empty one", () => {
  for (const text of ['bimlint: "0.1"\n', 'bimlint: "0.1"', 'bimlint: "0.1"\nrequirements: []\n', 'bimlint: "0.1"\nrequirements:\n']) {
    const out = putRequirement(text, NEW);
    assert.deepEqual(load(out).rules.map((r) => r.id), ["local/space"], text);
    assert.deepEqual(load(removeRequirement(out, "space")!).rules, []);
  }
  assert.equal(removeRequirement(FILE, "none"), undefined);
});

test("problems name the line, the requirement and the key", () => {
  assert.deepEqual(problems(FILE.replace("title: Doors", "titel: Doors")), [
    "/p/bimlint.yaml:10: /requirements/1 (door) must have required property 'title'",
    '/p/bimlint.yaml:11: /requirements/1 (door) unknown key "titel"',
  ]);
  assert.deepEqual(problems(FILE.replace("[T30, T60]", "{ oneof: [T30] }")), [
    '/p/bimlint.yaml:14: /requirements/1/require/Pset_DoorCommon.FireRating (door) unknown key "oneof"',
  ]);
  assert.match(problems(FILE + "x: [1\n")[0]!, /^\/p\/bimlint\.yaml:\d+: /);
});

test("validateRequirements: what a check would find only with a model", () => {
  assert.deepEqual(validateRequirements(load(FILE)), []);
  const bad = putRequirement(FILE, {
    id: "bad",
    title: "Bad",
    when: { phase: { from: "LPH12" } },
    for: { class: "IfcDor" },
    require: { "A.a": { min: "9 m", max: "8 mm" }, "A.b": { pattern: "(", dataType: "IfcLabl" }, "A.c": { max: "5 foo" }, "A.d": { min: "1 m", max: "2 m2" } },
  });
  const found = validateRequirements(load(bad));
  assert.ok(found.every((p) => p.rule === "local/bad"));
  assert.deepEqual(
    found.map((p) => [p.severity, p.message.split(/ \(|: /)[0]]),
    [["warning", "IfcDor is not an IFC class"], ["error", "LPH12 is not a phase"], ["error", "A.a"], ["error", "A.b"], ["warning", "A.b"], ["error", "A.c"], ["error", "A.d"]],
  );
});
