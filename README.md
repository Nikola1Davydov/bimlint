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
$ bimlint check model.ifc
IW 24 Beton   2Xk9pQ3r85Hv0mLwYt1aBc   error    Pset_WallCommon.FireRating is empty.         demo/wall-fire-rating
AW 30 Beton   0Qd7Lm2nW9sF1eR4tY6uIo   error    FireRating "F 90" does not match (F|REI)…    demo/wall-fire-rating
T 88.5        0Dr1Ab2Cd3Ef4Gh5Ij6Kl7   error    @OverallWidth 885 mm is below 900 mm.        demo/door-clear-width
…
5 errors, 2 warnings, 1 suppressed
```

> **Status: design phase.** The format (specification, JSON Schemas, examples) is being written and
> tested against real requirements. The checking engine and the command line come next. The output
> above shows the intended behaviour, taken from [the example](examples/getting-started).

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

## Validate the documents

```bash
cd tools/validate
npm ci
npm run validate
```

## Contributing

Discussions on the format are welcome now, before the engine exists: open an issue. See
[CONTRIBUTING.md](CONTRIBUTING.md) and [GOVERNANCE.md](GOVERNANCE.md).

## Licence

Code, specification and schemas: [MIT](LICENSE). Profiles: CC BY 4.0, stated in each profile.
