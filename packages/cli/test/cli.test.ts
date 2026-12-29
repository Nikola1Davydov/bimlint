import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadProject, MemoryFs, validateRequirements, parseSharedParameters, parseUserDefinedPropertySets } from "@bimlint/core";
import { validateFile } from "../src/validate.js";
import { inScope } from "../src/scope.js";
import { formatPropertySets, formatSharedParameters, neededParameters } from "../src/revit-files.js";
import { Readable } from "node:stream";
import { readIfcFile } from "@bimlint/ifc";
import { instructions } from "../src/agents.js";
import { serveMcp } from "../src/mcp.js";
import { main } from "../src/main.js";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const example = join(repo, "examples", "ifc");
const cliRoot = join(repo, "packages", "cli");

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
  assert.equal(await main(["check", join(example, "model.ifc"), "--lang", "fr"]), 2);
});

test("--lang de writes the messages in German, the problems unchanged", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bimlint-lang-"));
  const log = console.log;
  const write = process.stdout.write;
  process.stdout.write = (() => true) as never;
  console.log = () => {};
  try {
    await main(["check", join(example, "model.ifc"), "-c", join(example, "bimlint.yaml"), "--lang", "de", "-o", join(dir, "de.json")]);
    await main(["check", join(example, "model.ifc"), "-c", join(example, "bimlint.yaml"), "-o", join(dir, "en.json")]);
  } finally {
    process.stdout.write = write;
    console.log = log;
  }
  const de = JSON.parse(readFileSync(join(dir, "de.json"), "utf8"));
  const en = JSON.parse(readFileSync(join(dir, "en.json"), "utf8"));
  assert.ok(de.diagnostics.some((d: { message: string }) => d.message === "Klassifikation DIN 276 fehlt."));
  const strip = (r: { diagnostics: { message: string }[] }) => r.diagnostics.map(({ message: _, ...rest }) => rest);
  assert.deepEqual(strip(de), strip(en));
  rmSync(dir, { recursive: true });
});

test("--html writes the report as one page, in the language asked for", async () => {
  const out = join(mkdtempSync(join(tmpdir(), "bimlint-cli-")), "bericht.html");
  const code = await main(["check", join(example, "model.ifc"), "-c", join(example, "bimlint.yaml"), "--lang", "de", "--html", out, "-f", "json", "-o", join(dirname(out), "r.json")]);
  assert.equal(code, 1);
  const html = readFileSync(out, "utf8");
  assert.match(html, /^<!doctype html>/i);
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Prüfbericht: /);
  assert.match(html, /Klassifikation DIN 276 fehlt\./);
  assert.doesNotMatch(html, /<(link|img|script) [^>]*(src|href)=/);
});

test("mapping --from-revit-export: a mapping from the export's property sets", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bimlint-mapping-"));
  writeFileSync(join(dir, "psets.txt"), "PropertySet:\tPset_DoorCommon\tT\tIfcDoor\n\tFireRating\tLabel\tFire Rating\n\tAcousticRating\tLabel\tSchallschutz\n");
  writeFileSync(join(dir, "shared.txt"), "PARAM\ta1b2c3d4-0000-4000-8000-000000000002\tSchallschutz\tTEXT\t\t1\t1\n");
  const out = join(dir, "office.mapping.yaml");
  const error = console.error;
  console.error = () => {};
  let code;
  try {
    code = await main(["mapping", "--from-revit-export", join(dir, "psets.txt"), "--shared-parameters", join(dir, "shared.txt"), "-c", join(example, "bimlint.yaml"), "-o", out]);
    assert.equal(await main(["mapping"]), 2);
  } finally {
    console.error = error;
  }
  assert.equal(code, 0);
  const yaml = readFileSync(out, "utf8");
  assert.match(yaml, /Pset_DoorCommon\.FireRating:\n      revit: \{ builtin: DOOR_FIRE_RATING, binding: type \}/);
  assert.match(yaml, /guid: a1b2c3d4-0000-4000-8000-000000000002, name: Schallschutz/);
  assert.match(yaml, /#   Pset_WallCommon\.LoadBearing/);
  rmSync(dir, { recursive: true });
});

test("mapping: files as Revit writes them, a configuration that names the mapping, a wrong -c", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bimlint-mapping-"));
  const at = (name: string) => join(dir, name);
  // The property sets in the Windows code page, the shared parameters in UTF-16 with a BOM.
  writeFileSync(at("psets.txt"), Buffer.from("PropertySet:\tOffice_Tür\tI\tIfcDoor\n\tFW\tLabel\tFW_Klasse\n", "latin1"));
  writeFileSync(at("shared.txt"), Buffer.from("\uFEFF*PARAM\tGUID\tNAME\r\nPARAM\ta1b2c3d4-0000-4000-8000-000000000002\tFW_Klasse\tTEXT\r\n", "utf16le"));
  writeFileSync(at("empty.txt"), "nothing");
  writeFileSync(at("bimlint.yaml"), 'bimlint: "0.1"\nmapping: ./new.mapping.yaml\nrequirements:\n  - { id: a, title: A, for: { class: IfcDoor }, require: { Office_Tür.FW: null } }\n');
  const error = console.error;
  const errors: string[] = [];
  console.error = (m: string) => void errors.push(m);
  const run = (shared: string, config: string) =>
    main(["mapping", "--from-revit-export", at("psets.txt"), "--shared-parameters", at(shared), "-c", at(config), "-o", at("new.mapping.yaml")]);
  try {
    assert.equal(await run("shared.txt", "typo.yaml"), 2);
    assert.match(errors.join("\n"), /typo\.yaml/);
    assert.equal(await run("empty.txt", "bimlint.yaml"), 2);
    assert.equal(await run("shared.txt", "bimlint.yaml"), 0);
    assert.match(errors.join("\n"), /read as Windows-1252/);
  } finally {
    console.error = error;
  }
  const yaml = readFileSync(at("new.mapping.yaml"), "utf8");
  assert.match(yaml, /# Asked by the requirements\n    Office_Tür\.FW:\n      revit: \{ guid: a1b2c3d4-0000-4000-8000-000000000002, name: FW_Klasse \}/);
  rmSync(dir, { recursive: true });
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
  assert.equal(report.summary.rulesApplied, 5);
  assert.equal(code, report.summary.errors > 0 ? 1 : 0);
});

test("init writes the schema line editors validate with", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bimlint-cli-"));
  const config = join(dir, "bimlint.yaml");
  assert.equal(await main(["init", "-c", config]), 0);
  assert.match(readFileSync(config, "utf8").split("\n")[0]!, /^# yaml-language-server: \$schema=https:\/\/\S+\/schemas\/v0\.1\/config\.schema\.json$/);
});

test("skills install copies the skills, replaces its own, and never someone else's", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bimlint-skills-"));
  assert.equal(await main(["skills", "install", "--dir", dir]), 0);
  const names = readdirSync(dir).sort();
  assert.ok(names.includes("aia-to-profile") && names.includes("explain-report") && names.includes("office-mapping"), names.join());
  assert.ok(existsSync(join(dir, "office-mapping", "scripts", "candidates.py")));
  assert.ok(!existsSync(join(dir, "aia-to-profile", "evals")), "evals stay in the repository");
  assert.ok(existsSync(join(dir, "aia-to-profile", ".bimlint-skill")));

  // A reinstall replaces what bimlint installed.
  assert.equal(await main(["skills", "install", "--dir", dir]), 0);
  // A folder of the same name without the marker is someone's own: skipped, exit 1, untouched.
  rmSync(join(dir, "explain-report"), { recursive: true });
  mkdirSync(join(dir, "explain-report"));
  writeFileSync(join(dir, "explain-report", "SKILL.md"), "mine");
  assert.equal(await main(["skills", "install", "--dir", dir]), 1);
  assert.equal(readFileSync(join(dir, "explain-report", "SKILL.md"), "utf8"), "mine");
  assert.equal(await main(["skills", "install", "--dir", dir, "--force"]), 0);
  assert.notEqual(readFileSync(join(dir, "explain-report", "SKILL.md"), "utf8"), "mine");
});

test("skills lists the skills with their descriptions", async () => {
  assert.equal(await main(["skills"]), 0);
  assert.equal(await main(["skills", "remove"]), 2);
});

test("skills install goes to the shared agents folder by default, to Claude Code's with --agent claude", async () => {
  const { skillsTarget } = await import("../src/skills.js");
  const { homedir } = await import("node:os");
  assert.equal(skillsTarget({}), join(homedir(), ".agents", "skills"));
  assert.equal(skillsTarget({ agent: "claude" }), join(homedir(), ".claude", "skills"));
  assert.equal(skillsTarget({ project: true }), join(process.cwd(), ".agents", "skills"));
  assert.throws(() => skillsTarget({ agent: "nope" }), /unknown agent/);
  assert.equal(await main(["skills", "install", "--agent", "nope"]), 2);
});

test("skills show bundles a skill with its references and scripts into one document", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bimlint-show-"));
  const out = join(dir, "office-mapping.md");
  assert.equal(await main(["skills", "show", "office-mapping", "-o", out]), 0);
  const text = readFileSync(out, "utf8");
  assert.ok(!text.startsWith("---"), "no front matter");
  assert.match(text, /# Office mapping/);
  assert.match(text, /# File: references\/mapping\.md/);
  assert.match(text, /# File: scripts\/candidates\.py\n\n```python\n/);
  assert.ok(!/# File: tests\//.test(text), "tests stay out");
  // headings of an included reference are one level down
  assert.match(text, /^## Mappings: the format/m);
  assert.equal(await main(["skills", "show", "nope"]), 2);
});

test("the bin path has no leading ./ (npm 12 drops such a bin when publishing)", () => {
  const pkg = JSON.parse(readFileSync(join(cliRoot, "package.json"), "utf8")) as { bin: Record<string, string> };
  for (const [name, path] of Object.entries(pkg.bin)) {
    assert.ok(!path.startsWith("./"), `bin ${name}: ${path}`);
    assert.ok(existsSync(join(cliRoot, path)), `bin ${name}: ${path} is not built`);
  }
});

test("export: Excel, IDS and the shared parameters of the init requirements; the same bytes again", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bimlint-export-"));
  const config = join(dir, "bimlint.yaml");
  const out = join(dir, "out");
  const again = join(dir, "again");
  const { log, error } = console;
  const errors: string[] = [];
  console.log = () => {};
  console.error = (m: string) => void errors.push(m);
  try {
    assert.equal(await main(["init", "--lang", "de", "-c", config]), 0);
    assert.equal(await main(["export", "--lang", "de", "-c", config, "-o", out]), 0);
    assert.equal(await main(["export", "--lang", "de", "-c", config, "-o", again]), 0);
    assert.doesNotMatch(errors.join("\n"), /wird als Text angelegt/);
    // A parameter somebody added to the file is not thrown away.
    const file = join(out, "revit-shared-parameters.txt");
    const mine = readFileSync(file, "utf16le") + "PARAM\ta1b2c3d4-0000-4000-8000-000000000002\tMine\tTEXT\t\t1\t1\t\t1\r\n";
    writeFileSync(file, Buffer.from(mine, "utf16le"));
    assert.equal(await main(["export", "-c", config, "-o", out]), 2);
    assert.equal(readFileSync(file, "utf16le"), mine);
    assert.equal(await main(["export", "-c", config, "-o", out, "--force"]), 0);
    // The office's file already has the parameter: the same GUID.
    const office = join(dir, "office.txt");
    writeFileSync(office, "PARAM\t7ba0bc00-d1db-11e1-8000-00215ad4efdf\tPset_DoorCommon.FireRating\tTEXT\t\t1\t1\n");
    assert.equal(await main(["export", "-c", config, "-o", join(dir, "o2"), "--shared-parameters", office]), 0);
    assert.match(readFileSync(join(dir, "o2", "revit-shared-parameters.txt"), "utf16le"), /7ba0bc00-d1db-11e1-8000-00215ad4efdf\tPset_DoorCommon\.FireRating/);
  } finally {
    Object.assign(console, { log, error });
  }
  assert.deepEqual(readdirSync(again).sort(), ["anforderungen.ids", "anforderungen.xlsx", "revit-shared-parameters.txt"]);
  const text = readFileSync(join(again, "revit-shared-parameters.txt"), "utf16le");
  assert.equal(text[0], "\uFEFF");
  assert.match(text, /\r\nPARAM\t[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\tPset_WallCommon\.LoadBearing\tYESNO\t\t3\t1\t/);
  assert.equal(readFileSync(join(again, "revit-shared-parameters.txt")).equals(Buffer.from(text, "utf16le")), true);
  // Written stored, so its text is readable in the bytes.
  const xlsx = readFileSync(join(again, "anforderungen.xlsx"));
  assert.equal(xlsx.subarray(0, 4).toString("latin1"), "PK\u0003\u0004");
  assert.match(xlsx.toString("utf8"), /Türen haben eine Feuerwiderstandsklasse/);
  rmSync(dir, { recursive: true });
});

test("export: all phases and disciplines, unless the options narrow it", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bimlint-export-"));
  const config = join(dir, "bimlint.yaml");
  writeFileSync(
    config,
    `bimlint: "0.1"
context: { phase: LPH3, discipline: ARC }
requirements:
  - { id: always, title: Always, for: { class: IfcDoor }, require: { P.a: { dataType: IfcLabel } } }
  - { id: later, title: Later, description: Text., when: { phase: { from: LPH5 } }, for: { class: IfcDoor }, require: { P.b: { dataType: IfcLabel } } }
  - { id: pump, title: Pumps, when: { phase: [LPH3, LPH5], discipline: HLS }, for: { class: IfcPump }, require: { P.c: { dataType: IfcLabel } } }
`,
  );
  const run = async (name: string, ...options: string[]) => {
    const { log, error } = console;
    const lines: string[] = [];
    console.log = console.error = (m: string) => void lines.push(m);
    try {
      const code = await main(["export", "-c", config, "-o", join(dir, name), ...options]);
      if (code) return { code, lines };
    } finally {
      Object.assign(console, { log, error });
    }
    const read = (file: string) => readFileSync(join(dir, name, file));
    return {
      code: 0,
      lines,
      ids: [...read("requirements.ids").toString().matchAll(/identifier="local\/(\w+)"/g)].map((m) => m[1]),
      descriptions: [...read("requirements.ids").toString().matchAll(/<specification [^>]*description="([^"]*)"/g)].map((m) => m[1]),
      parameters: [...read("revit-shared-parameters.txt").toString("utf16le").matchAll(/PARAM\t\S+\tP\.(\w)/g)].map((m) => m[1]),
      excel: ["always", "later", "pump"].filter((id) => read("requirements.xlsx").includes(`local/${id}`)),
    };
  };
  const all = await run("all");
  assert.deepEqual([all.ids, all.parameters, all.excel], [["always", "later", "pump"], ["a", "b", "c"], ["always", "later", "pump"]]);
  assert.deepEqual(all.descriptions, ["Text. Applies: from LPH5", "Applies: LPH3, LPH5; HLS"]);
  assert.match(all.lines.join("\n"), /3 of 3 requirements, all phases and disciplines/);
  const later = await run("later", "--phase", "LPH6");
  assert.deepEqual([later.ids, later.parameters, later.excel], [["always", "later"], ["a", "b"], ["always", "later"]]);
  const hls = await run("hls", "--phase", "LPH3", "--discipline", "HLS");
  assert.deepEqual([hls.ids, hls.parameters, hls.excel], [["always", "pump"], ["a", "c"], ["always", "pump"]]);
  assert.match(hls.lines.join("\n"), /2 of 3 requirements, only LPH3, HLS/);
  assert.equal(validateFile(config).revitParameters, 3);
  assert.equal(validateFile(config, { phase: "LPH3", discipline: "ARC" }).revitParameters, 1);
  // Rules that are switched off stay so.
  writeFileSync(config, 'bimlint: "0.1"\nrules: { local/a: off }\nrequirements:\n  - { id: a, title: A, for: { class: IfcDoor }, require: { P.a: null } }\n');
  assert.equal(neededParameters(inScope(loadProject(config), {})).parameters.length, 0);
  rmSync(dir, { recursive: true });
});

test("export: parameter types from the constraints, sets that are not IFC's own, properties already mapped", () => {
  const dir = mkdtempSync(join(tmpdir(), "bimlint-export-"));
  writeFileSync(join(dir, "m.yaml"), 'bimlint: "0.1"\nmapping: { properties: { Office.Mapped: { revit: { name: X } } } }\n');
  writeFileSync(
    join(dir, "bimlint.yaml"),
    `bimlint: "0.1"
mapping: ./m.yaml
context: { phase: LPH2 }
requirements:
  - id: a
    title: A
    for: { class: IfcDoor, where: { Pset_DoorCommon.IsExternal: true } }
    require:
      Office.Width: { min: 900 mm }
      Office.U: { max: "1.3 W/(m2K)" }
      Office.Count: { dataType: IfcInteger }
      Office.Open: null
      Office.Kind: [a, b]
      Office.Code: [10, 20]
      Office.Weight: { max: 80 }
      Office.Mapped: null
      Office.Old: { prohibited: true }
      "Office.a:b": { dataType: IfcLabel }
      Qto_DoorBaseQuantities.Area: { min: 1 m2 }
      "@Name": null
  - { id: later, title: L, when: { phase: { from: LPH5 } }, for: { class: IfcDoor }, require: { Office.Later: null } }
`,
  );
  const { parameters, mapped } = neededParameters(loadProject(join(dir, "bimlint.yaml")));
  assert.deepEqual(
    parameters.map((p) => [p.name, p.type, p.typeGuessed]),
    [
      ["Office.Code", "TEXT", true],
      ["Office.Count", "INTEGER", false],
      ["Office.Kind", "TEXT", false],
      ["Office.Open", "TEXT", true],
      ["Office.U", "NUMBER", false],
      ["Office.Weight", "NUMBER", false],
      ["Office.Width", "LENGTH", false],
      ["Office.a_b", "TEXT", false],
      ["Pset_DoorCommon.IsExternal", "YESNO", false],
    ],
  );
  assert.deepEqual(mapped, ["Office.Mapped"]);
  // Readable by our own reader of that file; IFC's own sets are not in it.
  const { sets, problems } = parseUserDefinedPropertySets(formatPropertySets(parameters)!);
  assert.deepEqual(problems, []);
  assert.deepEqual(sets.map((s) => [s.name, s.classes]), [["Office", ["IfcDoor"]]]);
  assert.deepEqual(sets[0]!.properties.find((p) => p.name === "a:b")?.parameter, "Office.a_b");
  assert.equal(parseSharedParameters(formatSharedParameters(parameters)).size, 9);
  rmSync(dir, { recursive: true });
});

/** Runs a command and gives its exit code and output. */
async function run(args: string[]): Promise<{ code: number; out: string; err: string }> {
  const { log, error } = console;
  const out: string[] = [];
  const err: string[] = [];
  console.log = (m: string) => void out.push(m);
  console.error = (m: string) => void err.push(m);
  try {
    return { code: await main(args), out: out.join("\n"), err: err.join("\n") };
  } finally {
    Object.assign(console, { log, error });
  }
}

test("validate: exit code and problems, for people and as JSON", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bimlint-validate-"));
  const config = join(dir, "bimlint.yaml");
  assert.equal((await run(["init", "-c", config])).code, 0);
  const good = await run(["validate", "-c", config]);
  assert.equal(good.code, 0);
  assert.match(good.out, /is valid: 7 requirements, 4 Revit parameters/);
  writeFileSync(config, readFileSync(config, "utf8").replace("title: Doors", "titel: Doors"));
  const bad = await run(["validate", "-c", config, "-f", "json"]);
  assert.equal(bad.code, 2);
  const result = JSON.parse(bad.out);
  assert.equal(result.valid, false);
  assert.ok(result.problems.every((p: { line?: number; file?: string }) => p.line && p.file === config));
  assert.equal((await run(["validate", "-c", join(dir, "none.yaml")])).code, 2);
  assert.equal((await run(["validate", "-c", config, "-f", "sarif"])).code, 2);
  rmSync(dir, { recursive: true });
});

test("init and agents write AGENTS.md, and leave a file of somebody else alone", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bimlint-agents-"));
  const config = join(dir, "bimlint.yaml");
  await run(["init", "-c", config]);
  const agents = join(dir, "AGENTS.md");
  assert.match(readFileSync(agents, "utf8"), /^<!-- Written by bimlint .*\n# Working with BIM requirements/);
  assert.match(readFileSync(join(dir, "CLAUDE.md"), "utf8"), /@AGENTS\.md/);
  assert.equal((await run(["agents", "-c", config])).code, 0);
  writeFileSync(agents, "mine\n");
  assert.equal((await run(["agents", "-c", config])).code, 1);
  assert.equal(readFileSync(agents, "utf8"), "mine\n");
  rmSync(dir, { recursive: true });
});

test("the example of the skill edit-requirements is valid", () => {
  const yaml = /```yaml\n([\s\S]*?)```/.exec(instructions())![1]!;
  const project = loadProject("/p/bimlint.yaml", { fs: new MemoryFs({ "/p/bimlint.yaml": yaml }) });
  assert.deepEqual(validateRequirements(project), []);
  // Every kind of value the table shows.
  const values = [...instructions().matchAll(/^\| `(\{ dataType.*?\})` \|/gm)].map((m) => m[1]);
  assert.equal(values.length, 4);
  for (const v of values) {
    const text = `bimlint: "0.1"\nrequirements: [{ id: a, title: A, for: { class: IfcDoor }, require: { P.x: ${v} } }]\n`;
    assert.deepEqual(validateRequirements(loadProject("/p/b.yaml", { fs: new MemoryFs({ "/p/b.yaml": text }) })), [], v);
  }
});

test("mcp: reads, changes and checks one project, and refuses a change that is not valid", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bimlint-mcp-"));
  const config = join(dir, "bimlint.yaml");
  await run(["init", "-c", config]);
  const before = readFileSync(config, "utf8");
  const door = { id: "door-width", title: "Doors are wide enough", for: { class: "IfcDoor" }, require: { "Project.Width": { dataType: "IfcLengthMeasure", min: "800 mm" } } };
  const call = (name: string, args: object = {}) => ({ method: "tools/call", params: { name, arguments: args } });
  const requests = [
    { method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } },
    { method: "tools/list" },
    call("put_requirement", { requirement: { ...door, for: { klass: "IfcDoor" } } }),
    call("put_requirement", { requirement: door }),
    call("read_requirements"),
    call("export_requirements"),
    call("check_model", { path: join(example, "model.ifc"), limit: 1 }),
    call("check_model", { path: "/etc/passwd" }),
    call("remove_requirement", { id: "local/door-width" }),
    call("none"),
    { method: "resources/list" },
  ];
  const input = [...requests.map((r, i) => JSON.stringify({ jsonrpc: "2.0", id: i, ...r })), '{"jsonrpc":"2.0","method":"notifications/initialized"}', "{"].join("\n");
  const answers: { id: number; result?: any; error?: { code: number } }[] = [];
  await serveMcp(Readable.from([input]), (l) => void answers.push(JSON.parse(l)), {
    config, context: {}, language: "en", guide: "guide",
    readModel: async (path) => readIfcFile(path),
    exportFiles: (folder, out) => (out.log(folder), 0),
  });
  const text = (i: number) => answers[i]!.result.content[0].text as string;
  assert.equal(answers.length, requests.length + 1);
  assert.equal(answers[0]!.result.protocolVersion, "2025-06-18");
  assert.equal(answers[1]!.result.tools.length, 7);
  assert.equal(answers[2]!.result.isError, true);
  assert.match(text(2), /Not saved[\s\S]*unknown key "klass"/);
  assert.equal(text(3), "Saved door-width.");
  assert.match(text(4), /local\/door-width: Doors are wide enough/);
  assert.equal(text(5), join(dir, "bimlint-export"));
  assert.equal(JSON.parse(text(6)).problems.length, 1);
  assert.equal(answers[7]!.result.isError, true);
  assert.match(text(8), /^Removed/);
  assert.equal(answers[9]!.error!.code, -32602);
  assert.equal(answers[10]!.error!.code, -32601);
  assert.equal(answers[11]!.error!.code, -32700);
  assert.equal(readFileSync(config, "utf8"), before);
  rmSync(dir, { recursive: true });
});
