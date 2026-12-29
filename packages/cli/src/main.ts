// bimlint check <model.ifc | model.snapshot.json> [options]
// bimlint snapshot <model.ifc> [-o model.snapshot.json]
// bimlint ids [-c bimlint.yaml] [--schema IFC4] [-o requirements.ids]
// bimlint init [-c bimlint.yaml] [--lang de]
// bimlint validate [-c bimlint.yaml] [-f json]
// bimlint agents [-c bimlint.yaml] [--force]
// bimlint mcp [-c bimlint.yaml]
// bimlint export [-c bimlint.yaml] [-o bimlint-export] [--lang de] [--shared-parameters <file>]
// bimlint mapping --from-revit-export <psets.txt> [--shared-parameters <file>] [-c bimlint.yaml] [-o office.mapping.yaml]
// bimlint skills [install [--agent agents|claude] [--project | --dir <folder>] [--force] | show <name> [-o file]]
// Exit codes (spec 9): 0 no errors, 1 at least one error, 2 a configuration or usage error.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import {
  check,
  ConfigError,
  exportIds,
  formatConsole,
  formatHtml,
  formatMapping,
  formatSarif,
  LANGUAGES,
  loadProject,
  mappingFromRevitExport,
  parseSharedParameters,
  parseUserDefinedPropertySets,
  parseYaml,
  readDocument,
  requiredProperties,
  TOOL,
  validateDocument,
} from "@bimlint/core";
import type { Language } from "@bimlint/core";
import type { IfcSchema, Snapshot } from "@bimlint/core";
import { readIfcFile } from "@bimlint/ifc";
import { INIT_CONFIG, INIT_CONFIG_DE } from "./init.js";
import { requirementsWorkbook } from "./requirements-xlsx.js";
import { inScope } from "./scope.js";
import { formatPropertySets, formatSharedParameters, neededParameters, utf16le } from "./revit-files.js";
import { instructions, writeInstructions } from "./agents.js";
import { serveMcp } from "./mcp.js";
import type { Output } from "./mcp.js";
import { validateFile } from "./validate.js";
import { bundleSkill, installSkills, listSkills, skillsSource, skillsTarget } from "./skills.js";

const usage = `Usage:
  bimlint init                   writes a bimlint.yaml to start with, and AGENTS.md for AI agents
  bimlint validate               checks the requirements themselves, without a model
  bimlint check <model.ifc | model.snapshot.json> [options]
  bimlint snapshot <model.ifc> [-o model.snapshot.json]
  bimlint export [options]       writes the requirements for others: Excel, IDS 1.0 and the
                                 shared parameter file for Revit
  bimlint ids [options]          writes the rules that apply in the context as IDS 1.0
  bimlint mapping --from-revit-export <psets.txt>
                                 writes a mapping from the Revit IFC export's user-defined property sets
  bimlint agents                 writes or refreshes AGENTS.md (and CLAUDE.md, which points to it)
  bimlint mcp                    MCP server over stdin/stdout, for AI apps that cannot run commands
  bimlint skills                 lists the skills for AI assistants that come with Bimlint
  bimlint skills install         installs them into ~/.agents/skills (Codex, Cursor, Gemini CLI, Copilot, …)
  bimlint skills show <name>     prints one skill as a single Markdown document, for any chat assistant

Options of check:
  -c, --config <file>          bimlint.yaml (default: ./bimlint.yaml)
      --phase <code>           overrides context.phase
      --discipline <code>      overrides context.discipline
      --lang <en|de>           the language of messages and warnings (default: en)
  -f, --format <console|json|sarif>  output format (default: console)
  -o, --output <file>          write the JSON report to a file as well
      --sarif <file>           write the report as SARIF 2.1.0 to a file as well
      --html <file>            write the report as an HTML page to a file as well
      --write-baseline <file>  write the fingerprints of all problems as a baseline

Options of validate: -c, --phase, --discipline as above, and
  -f, --format <console|json>  json: { valid, requirements, revitParameters, problems }

Options of ids: -c, --phase, --discipline, -o as above, and
      --schema <IFC2X3|IFC4|IFC4X3_ADD2>  the IFC schema of the IDS (default: IFC4)

Options of export: -c, --schema as above, and
      --phase <code>           only what applies in this phase (default: all phases)
      --discipline <code>      only what applies to this discipline (default: all)
      --lang <en|de>           the language of the Excel file (default: en)
  -o, --output <folder>        where the files go (default: bimlint-export)
      --shared-parameters <file>   your shared parameter file: parameters of the same name keep their GUID
      --force                  replace a shared parameter file that holds other parameters too

Options of mapping:
      --from-revit-export <file>   the user-defined property set file of the Revit IFC export
      --shared-parameters <file>   the shared parameter file: shared parameters are found by GUID
  -c, --config <file>          lists first what the requirements ask for (default: bimlint.yaml, if it exists)
  -o, --output <file>          write the mapping to a file (default: print it)

Options of skills install:
      --agent <agents|claude>  the agent's skill folder (default: agents; claude: ~/.claude/skills)
      --project                into the project's folder (./.agents/skills, ./.claude/skills)
      --dir <folder>           into any other folder
      --force                  replace folders of the same name that Bimlint did not install
  -h, --help
  -v, --version`;

/** Reads a model: an IFC file through the adapter, anything else as a snapshot document. */
export async function readModel(path: string): Promise<Snapshot> {
  if (/\.ifc$/i.test(path)) {
    try {
      return await readIfcFile(path);
    } catch (e) {
      throw new ConfigError(`${path}: ${(e as Error).message}`);
    }
  }
  return readDocument<Snapshot>(path, "snapshot");
}

/** The model file as a SARIF consumer opens it, and the line of each element in it. */
export function sarifOptions(modelPath: string) {
  const abs = resolve(modelPath);
  const rel = relative(process.cwd(), abs);
  const artifactUri = rel && !rel.startsWith("..") && !isAbsolute(rel) ? rel.split(sep).join("/") : pathToFileURL(abs).href;
  const lines = new Map<string, number>();
  const text = readFileSync(abs, "utf8").split(/\r?\n/);
  if (/\.ifc$/i.test(modelPath)) {
    // STEP: the entity line, #12=IFCWALL('2Xk9pQ3r85Hv0mLwYt1aBc',…
    const re = /^#\d+\s*=\s*IFC\w+\s*\(\s*'([0-9A-Za-z_$]{22})'/i;
    text.forEach((line, i) => {
      const m = re.exec(line);
      if (m && !lines.has(m[1]!)) lines.set(m[1]!, i + 1);
    });
  } else {
    // A snapshot: the "id" of an element is followed by its "class" (partOf entries have a relation).
    const re = /"id"\s*:\s*"((?:[^"\\]|\\.)*)"/;
    text.forEach((line, i) => {
      const m = re.exec(line);
      if (m && !lines.has(m[1]!) && (/"class"\s*:/.test(line) || /^\s*"class"\s*:/.test(text[i + 1] ?? ""))) lines.set(m[1]!, i + 1);
    });
  }
  return { artifactUri, lineOf: (id: string) => lines.get(id), informationUri: "https://github.com/Nikola1Davydov/bimlint" };
}

export async function main(argv: string[]): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        config: { type: "string", short: "c" },
        phase: { type: "string" },
        discipline: { type: "string" },
        lang: { type: "string", default: "en" },
        format: { type: "string", short: "f", default: "console" },
        output: { type: "string", short: "o" },
        "write-baseline": { type: "string" },
        sarif: { type: "string" },
        html: { type: "string" },
        schema: { type: "string", default: "IFC4" },
        "from-revit-export": { type: "string" },
        "shared-parameters": { type: "string" },
        project: { type: "boolean" },
        dir: { type: "string" },
        agent: { type: "string" },
        force: { type: "boolean" },
        help: { type: "boolean", short: "h" },
        version: { type: "boolean", short: "v" },
      },
    });
  } catch (e) {
    console.error(`${(e as Error).message}\n\n${usage}`);
    return 2;
  }
  const { positionals } = parsed;
  const values = { ...parsed.values, config: parsed.values.config ?? "bimlint.yaml" };
  if (values.version) {
    console.log(TOOL.version);
    return 0;
  }
  const [command, model] = positionals;
  const arity = ["ids", "init", "mapping", "export", "validate", "agents", "mcp"].includes(command ?? "") ? 1 : 2;
  const skillsCall =
    command === "skills" &&
    (positionals.length === 1 || (positionals.length === 2 && model === "install") || (positionals.length === 3 && model === "show"));
  if (values.help || (!skillsCall && (!["check", "snapshot", "ids", "init", "mapping", "export", "validate", "agents", "mcp"].includes(command ?? "") || positionals.length !== arity))) {
    (values.help ? console.log : console.error)(usage);
    return values.help ? 0 : 2;
  }
  if (!["console", "json", "sarif"].includes(values.format!)) {
    console.error(`unknown format ${values.format}\n\n${usage}`);
    return 2;
  }

  if (!(LANGUAGES as readonly string[]).includes(values.lang!)) {
    console.error(`unknown language ${values.lang} (${LANGUAGES.join(", ")})\n\n${usage}`);
    return 2;
  }
  const language = values.lang as Language;

  const context: Record<string, string> = {};
  if (values.phase) context["phase"] = values.phase;
  if (values.discipline) context["discipline"] = values.discipline;

  if (command === "skills") {
    const source = skillsSource();
    const skills = source ? listSkills(source) : [];
    if (!skills.length) {
      console.error("no skills found in this installation of bimlint");
      return 2;
    }
    if (model === "show") {
      const skill = skills.find((s) => s.name === positionals[2]);
      if (!skill) {
        console.error(`no skill ${positionals[2]}; skills: ${skills.map((s) => s.name).join(", ")}`);
        return 2;
      }
      const text = bundleSkill(skill, TOOL.version);
      if (values.output) {
        writeFileSync(values.output, text);
        console.log(`wrote ${values.output}: paste it into any AI assistant as instructions`);
      } else process.stdout.write(text);
      return 0;
    }
    if (model !== "install") {
      for (const s of skills) console.log(`${s.name}\n  ${s.description}\n`);
      console.log("Install them: bimlint skills install (Codex, Cursor, Gemini CLI, Copilot, …: ~/.agents/skills)");
      console.log("              bimlint skills install --agent claude (Claude Code: ~/.claude/skills)");
      console.log("Any other assistant: bimlint skills show <name> -o <name>.md, and paste the file into the chat");
      return 0;
    }
    let target: string;
    try {
      target = skillsTarget({ dir: values.dir, project: values.project, agent: values.agent });
    } catch (e) {
      console.error((e as Error).message);
      return 2;
    }
    const { installed, skipped } = installSkills(skills, target, TOOL.version, values.force);
    for (const name of installed) console.log(`installed ${name}`);
    for (const name of skipped) console.error(`skipped ${name}: ${target} has a folder of that name that bimlint did not install (--force replaces it)`);
    console.log(`${installed.length} skill(s) in ${target}`);
    if (!values.dir && (values.agent ?? "agents") === "agents") console.log(`Claude Code reads its own folder: bimlint skills install --agent claude`);
    return skipped.length ? 1 : 0;
  }

  if (command === "init") {
    if (existsSync(values.config!)) {
      console.error(`${values.config} exists; nothing written`);
      return 2;
    }
    writeFileSync(values.config!, language === "de" ? INIT_CONFIG_DE : INIT_CONFIG);
    console.log(nextSteps(values.config, language));
    writeInstructions(dirname(values.config), values.force);
    return 0;
  }
  if (command === "validate" && values.format === "sarif") {
    console.error(`validate writes console or json\n\n${usage}`);
    return 2;
  }
  if (command === "agents") return writeInstructions(dirname(values.config), values.force) ? 0 : 1;
  if (command === "mcp") {
    // The protocol owns stdout; whatever a library prints goes to stderr.
    console.log = console.error;
    await serveMcp(process.stdin, (line) => void process.stdout.write(line + "\n"), {
      config: values.config,
      context,
      language,
      guide: instructions(),
      readModel,
      exportFiles: (folder, out) => exportCommand({ config: values.config, output: folder, schema: values.schema }, context, language, out),
    });
    return 0;
  }

  try {
    if (command === "validate") return validateCommand(values.config, context, values.format!);
    if (command === "export") return exportCommand(values, context, language);
    if (command === "mapping") return mappingCommand(values, parsed.values.config !== undefined);
    if (command === "ids") {
      const schema = values.schema as IfcSchema;
      if (!["IFC2X3", "IFC4", "IFC4X3_ADD2"].includes(schema)) {
        console.error(`unknown schema ${schema}\n\n${usage}`);
        return 2;
      }
      const project = loadProject(values.config!, { context });
      let result;
      try {
        result = exportIds(project, { schema });
      } catch (e) {
        throw new ConfigError((e as Error).message);
      }
      for (const n of result.notCarried) {
        console.error(`not carried: ${n.rule}: ${n.what}${n.ruleDropped ? " (rule not exported)" : ""}`);
      }
      if (values.output) writeFileSync(values.output, result.xml);
      else process.stdout.write(result.xml);
      return 0;
    }

    const snapshot = await readModel(model!);
    if (command === "snapshot") {
      const json = JSON.stringify(snapshot, null, 2) + "\n";
      if (values.output) writeFileSync(values.output, json);
      else process.stdout.write(json);
      return 0;
    }

    const { report, warnings, fingerprints } = check({ config: values.config!, snapshot, context, language });
    for (const w of warnings) console.error(`warning: ${w}`);
    const json = JSON.stringify(report, null, 2) + "\n";
    if (values.output) writeFileSync(values.output, json);
    if (values["write-baseline"]) {
      const baseline = { bimlint: "0.1", createdAt: new Date().toISOString(), fingerprints };
      writeFileSync(values["write-baseline"], JSON.stringify(baseline, null, 2) + "\n");
    }
    if (values.html) {
      const date = new Date().toISOString().slice(0, 10);
      writeFileSync(values.html, formatHtml(report, { language, warnings, date }));
    }
    let sarif: string | undefined;
    if (values.format === "sarif" || values.sarif) {
      sarif = JSON.stringify(formatSarif(report, sarifOptions(model!)), null, 2) + "\n";
      if (values.sarif) writeFileSync(values.sarif, sarif);
    }
    process.stdout.write(values.format === "json" ? json : values.format === "sarif" ? sarif! : formatConsole(report, language) + "\n");
    return report.summary.errors > 0 ? 1 : 0;
  } catch (e) {
    if (e instanceof ConfigError) {
      for (const p of e.problems) console.error(`configuration error: ${p}`);
      return 2;
    }
    throw e;
  }
}

/** What init tells a new user: what the file is, and the two things to do with it. */
function nextSteps(config: string, language: Language): string {
  const c = config === "bimlint.yaml" ? "" : ` -c ${config}`;
  return language === "de"
    ? `${config} angelegt: Beispiel-Anforderungen. Zuerst an die Anforderungen des Projekts anpassen, dann:

  npx bimlint validate${c}
      prüft, ob die Datei selbst stimmt

  npx bimlint export${c} --lang de
      schreibt daraus Excel, IDS und die gemeinsam genutzten Parameter für Revit

  npx bimlint check modell.ifc${c} --lang de --html bericht.html
      prüft ein IFC-Modell (aus Revit, ArchiCAD, … exportiert) und schreibt einen Bericht für den Browser

Alles läuft auf diesem Rechner; das Modell wird nirgends hochgeladen.`
    : `wrote ${config}: example requirements. Change them to those of your project, then:

  npx bimlint validate${c}
      checks the file itself

  npx bimlint export${c}
      writes them as Excel, IDS and the shared parameter file for Revit

  npx bimlint check model.ifc${c} --html report.html
      checks an IFC model (exported from Revit, ArchiCAD, …) and writes a report to open in the browser

Everything runs on this computer; the model is not uploaded anywhere.`;
}

/** Checks the requirements themselves: exit code 0 when they are valid, else 2. */
function validateCommand(config: string, context: Record<string, string>, format: string): number {
  const result = validateFile(config, context);
  if (format === "json") console.log(JSON.stringify(result, null, 2));
  else {
    for (const p of result.problems) console.error(`${p.severity}: ${p.text}`);
    if (result.valid) console.log(`${config} is valid: ${result.requirements} requirements, ${result.revitParameters} Revit parameters`);
  }
  return result.valid ? 0 : 2;
}

/** bimlint export: the requirements as the files other people and Revit read. */
function exportCommand(
  values: { config: string; output?: string; schema?: string; "shared-parameters"?: string; force?: boolean },
  context: Record<string, string>,
  language: Language,
  out: Output = console,
): number {
  const schema = values.schema as IfcSchema;
  if (!["IFC2X3", "IFC4", "IFC4X3_ADD2"].includes(schema)) {
    console.error(`unknown schema ${schema}\n\n${usage}`);
    return 2;
  }
  // Everything, unless the options narrow it: a file that silently leaves out requirements misleads.
  const all = loadProject(values.config);
  const project = inScope(all, context, language);
  const sharedPath = values["shared-parameters"];
  let shared: Map<string, string[]> | undefined;
  if (sharedPath) {
    try {
      shared = parseSharedParameters(decodeText(readFileSync(sharedPath)).text);
    } catch (e) {
      throw new ConfigError(`${sharedPath}: ${(e as Error).message}`);
    }
    if (!shared.size) throw new ConfigError(`${sharedPath}: no PARAM line: not a Revit shared parameter file`);
  }
  const { parameters, mapped } = neededParameters(project, shared);
  let ids;
  try {
    ids = exportIds(project, { schema });
  } catch (e) {
    throw new ConfigError((e as Error).message);
  }

  const de = language === "de";
  const folder = values.output ?? "bimlint-export";
  const parametersFile = join(folder, "revit-shared-parameters.txt");
  // Revit adds parameters to the file it uses: never throw away one that is not from here.
  if (existsSync(parametersFile) && !values.force) {
    const ours = new Set(parameters.map((p) => p.guid));
    const others = [...parseSharedParameters(decodeText(readFileSync(parametersFile)).text)].filter(([, guids]) => guids.some((g) => !ours.has(g)));
    if (others.length) {
      throw new ConfigError(
        `${parametersFile} holds ${others.length} parameters the requirements do not ask for (${others.slice(0, 3).map(([n]) => n).join(", ")}${others.length > 3 ? ", …" : ""}); nothing written. Choose another folder with -o, or replace it with --force`,
      );
    }
  }
  const files: [string, string | Uint8Array, string][] = [
    [join(folder, de ? "anforderungen.xlsx" : "requirements.xlsx"), requirementsWorkbook(all, parameters, language, context), de ? "die Anforderungen als Tabelle, zum Lesen und Abstimmen" : "the requirements as a table, to read and agree on"],
    [join(folder, de ? "anforderungen.ids" : "requirements.ids"), ids.xml, de ? "IDS 1.0 für andere Prüfwerkzeuge" : "IDS 1.0 for other checking tools"],
  ];
  if (parameters.length) {
    files.push([parametersFile, utf16le(formatSharedParameters(parameters)), de ? `${parameters.length} gemeinsam genutzte Parameter für Revit` : `${parameters.length} shared parameters for Revit`]);
  }
  const sets = formatPropertySets(parameters);
  if (sets) {
    files.push([join(folder, "revit-property-sets.txt"), sets, de ? "benutzerdefinierte Eigenschaftensätze für den IFC-Export aus Revit" : "user-defined property sets for the IFC export of Revit"]);
  }
  try {
    mkdirSync(folder, { recursive: true });
    for (const [path, content] of files) writeFileSync(path, content);
  } catch (e) {
    throw new ConfigError(`${folder}: ${(e as Error).message}`);
  }
  for (const [path, , what] of files) out.log(`${path}\n    ${what}`);
  const only = Object.values(context).join(", ");
  out.log(
    de
      ? `${project.rules.length} von ${all.rules.length} Anforderungen${only ? `, nur ${only}` : ", alle Leistungsphasen und Disziplinen"}`
      : `${project.rules.length} of ${all.rules.length} requirements${only ? `, only ${only}` : ", all phases and disciplines"}`,
  );

  for (const p of parameters.filter((p) => p.typeGuessed)) {
    out.error(
      de
        ? `prüfen: ${p.name} wird als Text angelegt, die Anforderungen nennen keinen Datentyp (dataType). In Revit lässt er sich später nicht ändern.`
        : `check: ${p.name} is written as text, the requirements state no dataType. Revit cannot change it later.`,
    );
  }
  if (mapped.length) {
    out.error(de ? `ohne neuen Parameter, im Mapping schon zugeordnet: ${mapped.join(", ")}` : `no new parameter, the mapping already names one: ${mapped.join(", ")}`);
  }
  const lost = ids.notCarried;
  if (lost.length) {
    out.error(de ? "In der IDS nicht ausdrückbar (bimlint prüft es trotzdem):" : "Not in the IDS, which cannot say it (bimlint still checks it):");
    for (const n of lost) out.error(`    ${n.rule}: ${n.what}${n.ruleDropped ? (de ? " (Regel fehlt in der IDS)" : " (rule not exported)") : ""}`);
  }
  return 0;
}

/** The text of a file Revit writes: UTF-16 (shared parameter files), UTF-8, or the Windows code page. */
export function decodeText(bytes: Uint8Array): { text: string; encoding: string } {
  const decode = (encoding: string, fatal = false) => ({ text: new TextDecoder(encoding, { fatal }).decode(bytes), encoding });
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return decode("utf-16le");
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return decode("utf-16be");
  try {
    return decode("utf-8", true);
  } catch {
    return decode("windows-1252");
  }
}

/** bimlint mapping --from-revit-export: the export's property sets as a mapping (spec 7.5). */
function mappingCommand(
  values: { config: string; output?: string; "from-revit-export"?: string; "shared-parameters"?: string },
  configGiven: boolean,
): number {
  const source = values["from-revit-export"];
  if (!source) {
    console.error(`mapping needs --from-revit-export <file>\n\n${usage}`);
    return 2;
  }
  const read = (path: string) => {
    try {
      const { text, encoding } = decodeText(readFileSync(path));
      if (encoding === "windows-1252") console.error(`warning: ${path}: not UTF-8 or UTF-16, read as Windows-1252`);
      return text;
    } catch (e) {
      throw new ConfigError(`${path}: ${(e as Error).message}`);
    }
  };
  const parsed = parseUserDefinedPropertySets(read(source));
  for (const p of parsed.problems) console.error(`warning: ${source}: ${p}`);
  const sharedPath = values["shared-parameters"];
  const shared = sharedPath ? parseSharedParameters(read(sharedPath)) : undefined;
  if (sharedPath && !shared!.size) throw new ConfigError(`${sharedPath}: no PARAM line: not a Revit shared parameter file`);
  // The configuration may already name the mapping this command is about to write.
  const required =
    configGiven || existsSync(values.config) ? requiredProperties(loadProject(values.config, { requirementsOnly: true })) : undefined;
  const result = mappingFromRevitExport(parsed, { shared, required });

  const header = [`From the user-defined property sets of the Revit IFC export: ${source}`];
  if (sharedPath) header.push(`GUIDs of shared parameters from ${sharedPath}`);
  const text = formatMapping(result, header);
  validateDocument(parseYaml(text, "the generated mapping"), "mapping", "the generated mapping", true);
  if (values.output) writeFileSync(values.output, text);
  else process.stdout.write(text);

  const count = (f: (e: (typeof result.entries)[number]) => boolean) => result.entries.filter(f).length;
  const summary = [
    `${result.entries.length} properties`,
    `${count((e) => e.revit.some((r) => r.guid))} by GUID`,
    `${count((e) => !e.revit.some((r) => r.guid) && e.revit.some((r) => r.builtin))} built-in`,
    `${count((e) => e.revit.every((r) => !r.guid && !r.builtin))} by name`,
  ];
  const several = count((e) => e.revit.length > 1);
  if (several) summary.push(`${several} with alternatives`);
  if (required) summary.push(`${count((e) => !!e.required)} of ${required.length} asked by ${values.config}`);
  console.error(summary.join(", ") + (values.output ? `; wrote ${values.output}` : ""));
  if (!sharedPath) console.error("Shared parameters are found by GUID: add --shared-parameters <file>.");
  if (result.notExported.length) console.error(`${result.notExported.length} properties the requirements ask for are not in this file (listed at the end): check that the export writes them by its other options.`);
  return 0;
}
