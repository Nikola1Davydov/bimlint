# Bimlint

**A linter for building models.** Bimlint checks BIM models against the client's information
requirements. Requirements are readable files, grouped into profiles you can share; models are
checked offline, in seconds, by a free tool.

```yaml
# bimlint.yaml
bimlint: "0.1"
extends:
  - "@de/bim-deutschland-muster-aia@1"   # the client's requirements
  - ./office-standard                     # your office's own
context:
  phase: LPH3
  discipline: ARC
rules:
  bimde/wall-external-u-value: warning    # agreed with the client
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

> **Status: early.** The format is tested against real requirements, and the reference engine
> ([`packages/core`](packages/core)) checks model snapshots. Reading IFC files directly comes next;
> until then a model reaches the engine as a snapshot (`*.snapshot.json`). Registry ids such as
> `@de/…` are not resolved yet: profiles are given by path.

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
- **Works with IDS**: exports IDS 1.0 for checking tools, imports IDS as requirements.
- **Offline and free**: models never leave your machine. MIT licence.

## Documents

| | |
| --- | --- |
| [Architecture and principles](docs/architecture.md) | The four layers and the ideas behind the format |
| [Specification v0.1](spec/v0.1/README.md) | The format and how models are checked |
| [JSON Schemas](schemas/v0.1) | The contract every document is validated against |
| [Example](examples/getting-started) | A profile, a configuration, a model and the expected report |
| [Engine](packages/core) | The reference implementation in TypeScript: library and command line |
| [Bundesbau example](examples/bundesbau) | The public federal BIM working aids as a profile: what translates and what does not yet |
| [Decisions](docs/adr) | Why the format is the way it is |
| [Strategy](docs/strategy.md) | Who it is for and how it is meant to spread |

## Editor support

Every example starts with a schema comment, so VS Code with the
[YAML extension](https://marketplace.visualstudio.com/items?itemName=redhat.vscode-yaml) validates
and completes the files:

```yaml
# yaml-language-server: $schema=../../schemas/v0.1/requirements.schema.json
```

## Run the engine

```bash
cd packages/core
npm ci
npm run build
cd ../../examples/getting-started
node ../../packages/core/dist/src/cli.js check model.snapshot.json
```

`--format json` prints the report, `-o report.json` writes it, `--phase` and `--discipline` override
the context, `--write-baseline` records today's problems as a baseline. Exit codes: 0 no errors,
1 errors, 2 a configuration error.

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
