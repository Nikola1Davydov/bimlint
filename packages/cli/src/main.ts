// bimlint check <model.ifc | model.snapshot.json> [options]
// bimlint snapshot <model.ifc> [-o model.snapshot.json]
// Exit codes (spec 9): 0 no errors, 1 at least one error, 2 a configuration or usage error.

import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { check, ConfigError, formatConsole, readDocument, TOOL } from "@bimlint/core";
import type { Snapshot } from "@bimlint/core";
import { readIfcFile } from "@bimlint/ifc";

const usage = `Usage:
  bimlint check <model.ifc | model.snapshot.json> [options]
  bimlint snapshot <model.ifc> [-o model.snapshot.json]

Options of check:
  -c, --config <file>          bimlint.yaml (default: ./bimlint.yaml)
      --phase <code>           overrides context.phase
      --discipline <code>      overrides context.discipline
  -f, --format <console|json>  output format (default: console)
  -o, --output <file>          write the JSON report to a file as well
      --write-baseline <file>  write the fingerprints of all problems as a baseline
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

export async function main(argv: string[]): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        config: { type: "string", short: "c", default: "bimlint.yaml" },
        phase: { type: "string" },
        discipline: { type: "string" },
        format: { type: "string", short: "f", default: "console" },
        output: { type: "string", short: "o" },
        "write-baseline": { type: "string" },
        help: { type: "boolean", short: "h" },
        version: { type: "boolean", short: "v" },
      },
    });
  } catch (e) {
    console.error(`${(e as Error).message}\n\n${usage}`);
    return 2;
  }
  const { values, positionals } = parsed;
  if (values.version) {
    console.log(TOOL.version);
    return 0;
  }
  const [command, model] = positionals;
  if (values.help || !["check", "snapshot"].includes(command ?? "") || positionals.length !== 2) {
    (values.help ? console.log : console.error)(usage);
    return values.help ? 0 : 2;
  }
  if (values.format !== "console" && values.format !== "json") {
    console.error(`unknown format ${values.format}\n\n${usage}`);
    return 2;
  }

  try {
    const snapshot = await readModel(model!);
    if (command === "snapshot") {
      const json = JSON.stringify(snapshot, null, 2) + "\n";
      if (values.output) writeFileSync(values.output, json);
      else process.stdout.write(json);
      return 0;
    }

    const context: Record<string, string> = {};
    if (values.phase) context["phase"] = values.phase;
    if (values.discipline) context["discipline"] = values.discipline;

    const { report, warnings, fingerprints } = check({ config: values.config!, snapshot, context });
    for (const w of warnings) console.error(`warning: ${w}`);
    const json = JSON.stringify(report, null, 2) + "\n";
    if (values.output) writeFileSync(values.output, json);
    if (values["write-baseline"]) {
      const baseline = { bimlint: "0.1", createdAt: new Date().toISOString(), fingerprints };
      writeFileSync(values["write-baseline"], JSON.stringify(baseline, null, 2) + "\n");
    }
    process.stdout.write(values.format === "json" ? json : formatConsole(report) + "\n");
    return report.summary.errors > 0 ? 1 : 0;
  } catch (e) {
    if (e instanceof ConfigError) {
      for (const p of e.problems) console.error(`configuration error: ${p}`);
      return 2;
    }
    throw e;
  }
}
