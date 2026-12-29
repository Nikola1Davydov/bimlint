# Bimlint

**A linter for building models.** Bimlint checks BIM models against the client's information
requirements. Requirements are readable files, grouped into profiles you can share; models are
checked offline, in seconds, by a free tool.

```yaml
# bimlint.yaml
bimlint: "0.1"
extends:
  - ./profiles/client        # the client's requirements, a folder with a profile
  - ./profiles/office        # your office's own
context:
  phase: LPH3
  discipline: ARC
rules:
  client/wall-external-u-value: warning    # agreed with the client
```

```yaml
# a requirement in a profile
- id: wall-fire-rating
  title: Load-bearing walls have a fire rating
  source: { document: AIA, section: "4.2" }
  when: { phase: { from: LPH3 } }
  for:
    class: IfcWall
    where: { Pset_WallCommon.LoadBearing: true }
  require:
    Pset_WallCommon.FireRating: { pattern: "(F|REI)[0-9]{2,3}" }
```

```text
$ bimlint check model.snapshot.json
Checked against @examples/getting-started@0.1.0 (phase LPH3, discipline ARC)
4 of 10 checked elements meet every requirement (40 %).

  ✗  33 % Load-bearing walls have a fire rating  [1 of 3]
  ✗  33 % External walls meet the thermal transmittance limit  [1 of 3]
  -     Walls are classified by cost group (DIN 276)  [demo/wall-cost-group, not applied: phase]
  ✗  50 % Doors are at least 900 mm wide  [1 of 2]
  ✗  50 % Spaces are numbered storey.number  [1 of 2]
  ✗   0 % No proxy elements  [0 of 2, 1 accepted]

Problems:
  demo/wall-fire-rating
    error   IfcWall IW 24 Beton (2Xk9pQ3r85Hv0mLwYt1aBc): Pset_WallCommon.FireRating is empty.
    error   IfcWall AW 30 Beton (0Qd7Lm2nW9sF1eR4tY6uIo): Pset_WallCommon.FireRating "F 90" does not match (F|REI)[0-9]{2,3}.
  …

5 errors, 2 warnings, 0 infos, 1 suppressed; 5 rules applied, 1 skipped, 11 elements in the model.
```

> **Status: 0.1, early.** The format is tested against real requirements; the engine checks IFC files
> (IFC2X3, IFC4, IFC4.3) and model snapshots, writes reports as text, HTML, JSON and SARIF, and exports the requirements as Excel, IDS 1.0 and Revit shared parameters.
> Its verdicts are cross-checked against [ifctester](tools/ids-crosscheck) on public models.
> Not yet: profiles by registry id (`@de/…`; give a path), IDS import, adapters for authoring tools.

## Quick start

Auf Deutsch, Schritt für Schritt: [Schnellstart](docs/de/schnellstart.md).

You write down **once** what a model must contain. Bimlint turns that into the files everyone else
needs, and checks the finished IFC model against it.

```text
                       ┌─> requirements.xlsx             to read and agree on
bimlint.yaml ─ export ─┼─> requirements.ids              for other checking tools
(requirements)         └─> revit-shared-parameters.txt   parameters for Revit
      │                              │
      │                    fill in in Revit, export as IFC
      │                              │
      └────────── check <── model.ifc ───> report.html   what is still missing
```

There is no window: Bimlint runs in the terminal, and `npx` downloads it on the first call (Node.js 22
or later). The model stays on your computer.

**Nothing to install:** the [sandbox](https://nikola1davydov.github.io/bimlint/) does the same in the browser. Choose
requirements, add parameters of your own, download the Revit parameters, Excel and IDS, and check an IFC
file if you like. Nothing is uploaded.

```bash
npx bimlint init                                 # 1. writes bimlint.yaml: example requirements to adapt
npx bimlint validate                             #    after every change: is the file right?
npx bimlint export                               # 2. Excel, IDS and Revit parameters from them
npx bimlint check model.ifc --html report.html   # 3. checks a model; open report.html in the browser
```

Between 2 and 3, in Revit: *Manage → Shared Parameters → Browse* to `revit-shared-parameters.txt`, then
*Manage → Project Parameters → New → Shared parameter* and tick the categories (the Excel file lists the
IFC classes). The parameters are named as in IFC (`Pset_DoorCommon.FireRating`), the name the Revit IFC
export looks for. Property sets of your own also need `revit-property-sets.txt` in the export settings.

Edit `bimlint.yaml` (VS Code with the YAML extension completes it): add the client's requirements,
or point `extends` at a profile folder.

**With an AI agent**, any vendor: `init` also writes `AGENTS.md`, so an agent opened in the folder knows the format
and the rules. Say what you need (*"doors need a clear width of at least 90 cm from LPH 3"*); it edits
`bimlint.yaml` and runs `validate`. AI apps without file access use the MCP server [`bimlint mcp`](packages/cli#readme),
and any chat takes `npx bimlint skills show edit-requirements`. `npx bimlint skills install` adds skills that translate an AIA into a profile, explain a report and write an office's mapping
([which assistant reads what](skills/README.md)).

Public IFC models to try it on, valid ones first, from a few KB to 376 MB, and how large a model Bimlint reads (1 GB: about 80 s and 8 GB of memory): [docs/test-models.md](docs/test-models.md).

## Why

Every client writes its requirements (AIA, EIR, attribute tables) as PDF and Excel. On every project
a BIM coordinator turns them into parameters, filters and checks by hand, and problems surface late,
at delivery. The same client's requirements are worked out again by every office.

Bimlint takes the approach that worked for source code: requirements become rules, rules are shared
as versioned profiles, and every model can be checked by anyone, at any time, before it is delivered.

- **Readable**: YAML that a coordinator can review and a language model can write.
- **Portable**: requirements use IFC names; each office maps its own parameter names once.
- **Context-aware**: one profile knows what applies in which phase and discipline.
- **Fits real projects**: severities, per-element overrides, documented exceptions, and a baseline
  for projects that already have many problems.
- **Works with IDS**: exports IDS 1.0 for checking tools; importing IDS as requirements is planned.
- **Offline and free**: models never leave your machine. MIT licence.

## Documents

| | |
| --- | --- |
| [Architecture and principles](docs/architecture.md) | The four layers and the ideas behind the format |
| [Specification v0.1](spec/v0.1/README.md) | The format and how models are checked |
| [JSON Schemas](schemas/v0.1) | The contract every document is validated against |
| [Example](examples/getting-started) | A profile, a configuration, a model and the expected report |
| [Engine](packages/core) | The reference implementation in TypeScript, with the [IFC adapter](packages/ifc) and the [command line](packages/cli) |
| [IFC example](examples/ifc) | A hand-written IFC4 file checked against the Bundesbau profile |
| [Bundesbau example](examples/bundesbau) | The public federal BIM working aids as a profile: what translates and what does not yet |
| [Agent skills](skills) | For AI assistants of any vendor: change requirements, translate an AIA into a profile, explain a report, write an office mapping |
| [Decisions](docs/adr) | Why the format is the way it is |
| [Strategy](docs/strategy.md) | Who it is for and how it is meant to spread |

## Editor support

Every example starts with a schema comment, so VS Code with the
[YAML extension](https://marketplace.visualstudio.com/items?itemName=redhat.vscode-yaml) validates
and completes the files:

```yaml
# yaml-language-server: $schema=../../schemas/v0.1/requirements.schema.json
```

## Run it from the repository

```bash
npm ci
npm run build
cd examples/ifc
node ../../packages/cli/dist/src/cli.js check model.ifc
```

`bimlint check` takes an IFC file or a snapshot (`*.snapshot.json`); `bimlint snapshot model.ifc`
shows what the engine sees of a model; `bimlint export` writes the requirements as Excel, IDS 1.0 and Revit parameters; `bimlint ids` only the IDS; `bimlint mapping --from-revit-export` writes a mapping from the Revit IFC export settings; `-f sarif` or
`--sarif report.sarif` writes the report for GitHub code scanning and editors; `--html report.html` writes it as a page for people (prints to PDF). `--format json` prints the report, `-o report.json` writes it,
`--phase` and `--discipline` override the context, `--lang de` writes the messages in German, `--write-baseline` records today's problems as a
baseline. Exit codes: 0 no errors, 1 errors, 2 a configuration error.

| Package | |
| --- | --- |
| [`packages/core`](packages/core) | `@bimlint/core`: the engine, as a library. Knows no file format of any tool. |
| [`packages/ifc`](packages/ifc) | `@bimlint/ifc`: IFC file → snapshot, with [web-ifc](https://github.com/ThatOpen/engine_web-ifc). |
| [`packages/cli`](packages/cli) | `bimlint`: the command line. |

## Changes

See [CHANGELOG.md](CHANGELOG.md).

## Validate the documents

```bash
cd tools/validate
npm ci
npm run validate
```

## Contributing

Discussions on the format are welcome: open an issue. See
[CONTRIBUTING.md](CONTRIBUTING.md) and [GOVERNANCE.md](GOVERNANCE.md).

## Licence

Code, specification and schemas: [MIT](LICENSE). Profiles: CC BY 4.0, stated in each profile.
