# Changelog

All notable changes. Versions follow [Semantic Versioning](https://semver.org); the format version
(`bimlint: "0.1"`) is versioned separately in [spec](spec).

## Unreleased

- `bimlint validate`: checks the requirements without a model, every problem with its line or rule, also as JSON.
  Finds what the schema cannot: unknown IFC classes and data types, phases, patterns, units, bounds no value fits.
- Problems in a document name the line, the requirement and the unknown key. In the API: `ConfigError.details`,
  `validateRequirements(project)`, and `putRequirement` / `removeRequirement`, which change one requirement in
  the text of a file and keep everything else, comments and layout included (`setValue` does so for one value).
- `bimlint/export` for other programs, also in a browser: the Excel, Revit and description functions of the command line.
- For AI agents: the skill `edit-requirements`; `bimlint init` writes it as `AGENTS.md` beside `bimlint.yaml` (with a
  `CLAUDE.md` that points to it), `bimlint agents` does so for an existing project.
- `bimlint mcp`: an MCP server for AI apps that cannot run commands; reads, changes, validates and exports the
  requirements of one project and checks models against them.
- `bimlint export`: the requirements as an Excel table, IDS 1.0 and a Revit shared parameter file (with
  the property sets for the IFC export where the requirements use sets of their own). They hold the requirements
  of all phases and disciplines; `--phase` and `--discipline` narrow them.
- The sandbox starts with the requirements instead of a model: which parameters are needed and what for,
  grouped by element, with the files for Revit, Excel and IDS beside them. Requirements can be switched off, parameters
  of your own added, and the result saved as `bimlint.yaml`. Checking a model is an optional last step.
- The quick start explains what `bimlint.yaml` is for and how it leads to Excel, IDS, Revit and the check;
  `bimlint init` prints the next steps, `init --lang de` writes the requirements in German.
- `bimlint mapping` understands `BuiltInParameter.<name>` in the export's property set file.
- [docs/test-models.md](docs/test-models.md): public IFC models to test with, their terms, and how
  large a model Bimlint reads (measured up to 1.1 GB). `tools/stress-ifc` makes a model of any size
  for load tests.
- `bimlint mapping --from-revit-export psets.txt [--shared-parameters shared.txt]`: a mapping from
  the user-defined property set file of the Revit IFC export. Shared parameters by GUID, built-in
  ones by `BuiltInParameter`, the rest by name; several parameters of one property as a list; with a configuration, the properties its
  requirements ask for first and those the export file does not write listed. In the API:
  `parseUserDefinedPropertySets`, `parseSharedParameters`, `mappingFromRevitExport`,
  `formatMapping`, and `requiredProperties(project)`, the properties a project's requirements read
  (what an adapter for an authoring tool needs to read).
- Mappings name a Revit parameter as adapters will find it (spec 7.5): a shared parameter by `guid`
  alone (`name` only documents it), a built-in parameter by `builtin` (`DOOR_FIRE_RATING`, the same
  in every language of Revit), a project or family parameter by `name`. `revit.name` is no longer
  required. `revit` may also be a list of parameters, tried in order for each element. The `office-mapping` skill writes them so.

## 0.2.0 – 2026-12-21

- The report as an HTML page: `bimlint check --html report.html`, `formatHtml(report)` in the API,
  "Bericht (HTML)" in the sandbox. One file with no outside resources: model and requirements,
  compliance per rule, findings with their sources, accepted problems and what the report claims
  (spec 9.4). Prints to PDF; text from profiles and models is escaped.
- The engine runs in a browser: `@bimlint/core` reads files through `options.fs` (`MemoryFs` for
  files in memory, the disk in Node), carries its schemas and IFC class data as modules and computes
  fingerprints without `node:crypto` (unchanged values). `@bimlint/ifc` reads IFC bytes in a
  browser; `configureWebIfc` says where `web-ifc.wasm` is served. Both packages have a `browser`
  entry, which bundlers pick by themselves.
- Messages, warnings and the console view in German: `bimlint check --lang de`, `language: "de"` in
  the API, the sandbox always. Only the words change: problems and fingerprints are the same in
  every language (spec 9.1). Numbers are written with a decimal comma in German.
- The sandbox (`apps/sandbox`, [nikola1davydov.github.io/bimlint](https://nikola1davydov.github.io/bimlint/)):
  drop an IFC file, choose built-in requirements or a project folder, phase and discipline; the
  report with the share of passing elements per rule, the findings with their sources, downloads
  of the report, SARIF and the requirements as IDS. German interface; the check runs in a Web
  Worker and the model stays on the machine.
- `tools/browser-smoke` bundles both for the browser and checks `examples/ifc` in Chromium (CI).

## 0.1.1 – 2026-12-21

- The `bimlint` command is declared as `dist/src/cli.js`: npm 12 drops a bin path written with a
  leading `./` when it publishes.
- Releases are staged on npm from GitHub Actions without a token (trusted publishing) and published
  once a maintainer approves them.

## 0.1.0 – 2026-12-19

The first release of the format and its reference implementation.

### Format (spec v0.1)

- Requirements, profiles and project configuration in YAML, validated by JSON Schemas.
- Requirements by class, with `where` filters, attributes, properties, classifications, materials and
  spatial or aggregation membership (`partOf`).
- Constraints: `equals`, `in`, `pattern`, `min`/`max` (and exclusive), `minLength`/`maxLength`,
  `dataType`, `optional`, `prohibited`, `unique`; units in values (`900 mm`).
- Context (HOAI phase, discipline) with `when`, severities, per-element overrides, documented
  exceptions, a baseline, and stable fingerprints of problems.
- What a report claims and what it does not (spec 9.4).

### Packages

- `@bimlint/core`: the engine. Checks a snapshot against a project and writes the report as text,
  JSON or SARIF 2.1.0; exports the rules of a context as IDS 1.0 and lists what IDS cannot carry.
- `@bimlint/ifc`: reads IFC2X3, IFC4 and IFC4X3 files into a snapshot (web-ifc).
- `bimlint`: the command line: `init` (with the schema line for editors), `check`, `snapshot`, `ids`,
  `skills` (lists the agent skills that ship with it, installs them for Codex, Cursor, Gemini CLI,
  Copilot (`.agents/skills`) or Claude Code, or bundles one into a single document for any chat
  assistant). Warns when a profile is written
  for another IFC schema than the model's; `extends` takes `.` and `..` as paths.

### Agent skills

- `aia-to-profile`: translates an AIA, BAP or LOIN table into a profile, with tests and a
  translation report that lists what was not translated and the questions for the client.
- `explain-report`: explains a report: the causes behind the problems and where to fix them in
  Revit, ArchiCAD or the IFC export.
- `office-mapping`: writes an office's mapping from check reports and snapshots of its models, each
  entry with its evidence, and lists what the export or template must change.
- Open Agent Skills format, no vendor assumed: `npx bimlint skills install`, or
  `npx bimlint skills show <name>` for assistants without skill folders.

### Verification

- The engine's verdicts are compared with ifctester (IfcOpenShell) through the IDS export, on
  generated edge cases and on the public buildingSMART Duplex and Medical-Dental models; every
  difference is either fixed or documented (`tools/ids-crosscheck`).

### Examples

- Getting started, an IFC example, and the federal BIM working aids (Bundesbau) as a profile.
