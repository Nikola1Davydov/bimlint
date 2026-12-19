# The parts of the Bimlint format a profile uses

A summary of [spec v0.1](https://github.com/Nikola1Davydov/bimlint/blob/main/spec/v0.1/README.md),
sections 4 to 7. Where this file and the specification differ, the specification is right.

## profile.yaml

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/Nikola1Davydov/bimlint/main/schemas/v0.1/profile.schema.json
bimlint: "0.1"
profile:
  id: "@acme/aia-campus"          # @<org>/<name>
  prefix: campus                  # rule ids become campus/<requirement id>
  version: 0.1.0                  # semver of the profile: stricter = minor, looser or removed = major
  title: AIA Campus Nord — checkable model requirements
  description: >
    Translated from the AIA of … Not every requirement is checkable; see README.md.
  publisher: Acme Planung GmbH
  source: { document: AIA Campus Nord, edition: "2025-03" }
  status: community               # community | verified | official
  license: proprietary            # CC-BY-4.0 only if the issuer allows publishing
  ifc: [IFC4]
  phaseScheme: hoai               # or an ordered list: [M1, M2, M3, M4]
include:
  - general.requirements.yaml
  - walls.requirements.yaml
```

## A requirements file

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/Nikola1Davydov/bimlint/main/schemas/v0.1/requirements.schema.json
bimlint: "0.1"
requirements:
  - id: wall-fire-rating                  # lowercase words with hyphens, unique in the profile
    title: Tragende Wände haben eine Feuerwiderstandsklasse
    description: Optional; assumptions and notes go here.
    source: { document: AIA Campus Nord, edition: "2025-03", section: "5.3.2", page: 31 }
    severity: warning                     # error (default) | warning | info
    when:
      phase: { from: LPH3 }               # LPH3 | [LPH3, LPH5] | { from: LPH3, to: LPH5 }
      discipline: ARC                     # or a list
    for:
      class: IfcWall                      # or a list; subtypes included unless exactClass: true
      predefinedType: SHEAR               # optional
      where:                              # optional filter, all conditions must hold
        Pset_WallCommon.LoadBearing: true
    require:                              # or: prohibited: true (such elements must not exist)
      Pset_WallCommon.FireRating: { pattern: "(F|REI)[0-9]{2,3}" }
    message: Optional fixed text of every diagnostic.
```

## Conditions (keys of `where` and `require`)

| Key | Checks |
| --- | --- |
| `Pset_X.Prop` | property `Prop` of property set `Pset_X` (text before the first dot is the set); quantity sets too: `Qto_SpaceBaseQuantities.NetFloorArea` |
| `"@Name"` | IFC attribute (quote it: `@` starts YAML tokens) |
| `classification` | `{ system: DIN 276, code: { pattern: "3[0-9]{2}" } }` |
| `material` | a material name matches the constraint |
| `partOf` | `{ class: IfcBuildingStorey }`; optional `relation`: `contained`, `aggregated`, `group`, `nested`, `fills` |

Under `require` the property must be present and not empty (blank text counts as empty), then
match the constraint. Under `where` a missing property means the element is not selected.

## Constraints

| Form | Meaning |
| --- | --- |
| `null` or nothing | present, not empty |
| `true`, `F90`, `3` | equals |
| `[F30, F60, F90]` | one of |
| `{ equals: v }`, `{ in: [a, b] }` | the same, as objects (to combine with other keys) |
| `{ pattern: "…" }` | XML Schema regex over the whole value (no `^`/`$`) |
| `{ min: 800 mm, max: 2.5 m }`, `minExclusive`, `maxExclusive` | bounds; a unit after a space, converted to SI |
| `{ minLength: 1, maxLength: 64 }` | text length |
| `{ dataType: IfcBoolean }` | data type of the value |
| `{ optional: true, … }` | check only if present |
| `{ prohibited: true }` | must not be present |
| `{ unique: true }` | no two checked elements share the value (only under `require`) |

Keys of one object combine with AND. Units: `m mm cm km`, `m2 mm2 cm2`, `m3 cm3 l`, `kg g t`,
`rad deg`, `N kN`, `Pa kPa MPa N/mm2`, `W/(m2·K)`, `s min h`. Text comparison is exact (case and
spaces count); numbers compare with a relative tolerance of 1e-6.

## A project configuration (bimlint.yaml)

```yaml
bimlint: "0.1"
extends: [../profile]        # a path to the profile folder
context: { phase: LPH3, discipline: ARC }
rules:                        # optional: severity per rule id or wildcard; off disables
  campus/wall-fire-rating: error
overrides:                    # per element: severities for the elements that match `for`
  - for: { class: IfcBuildingElementProxy, predefinedType: PROVISIONFORVOID }
    rules: { campus/no-proxies: off }     # agreed with the client: openings are proxies (question F1)
requirements: []              # requirements of this project only, prefix local
mapping: ./revit.mapping.yaml # office parameter names and alternative IFC names (spec 7.5)
exceptions: ./bimlint.exceptions.yaml    # named elements with a reason (spec 7.6)
```

`overrides` is how a project carves out an agreed exception from a profile rule; a profile itself
cannot say "all proxies except openings" in 0.1 (there is no negation).

## A test snapshot (tests/cases.snapshot.json)

```json
{
  "bimlint": "0.1",
  "model": { "schema": "IFC4", "name": "Test cases of the profile" },
  "elements": [
    { "id": "storey-1", "class": "IfcBuildingStorey", "attributes": { "Name": "EG" } },
    {
      "id": "wall-fire-rating-ok", "class": "IfcWall",
      "attributes": { "Name": "AW 1" },
      "properties": {
        "Pset_WallCommon.LoadBearing": true,
        "Pset_WallCommon.FireRating": "F90",
        "Qto_WallBaseQuantities.Width": { "value": 0.3, "unit": "m" }
      },
      "classifications": [{ "system": "DIN 276", "code": "331" }],
      "materials": ["Stahlbeton"],
      "partOf": [{ "id": "storey-1", "relation": "contained" }]
    },
    {
      "id": "wall-fire-rating-bad", "class": "IfcWall",
      "properties": { "Pset_WallCommon.LoadBearing": true, "Pset_WallCommon.FireRating": "F 90" },
      "partOf": [{ "id": "storey-1", "relation": "contained" }]
    }
  ]
}
```

Measures in a snapshot are in SI units (`0.3` m, not `300`). Booleans are JSON booleans. An element
id is any text. Give every test element everything the other rules need, so that a `-bad` element
fails only on the rule it is for.

## Commands

```bash
npx bimlint ids -c bimlint.yaml -o /dev/null                       # load and validate; lists what IDS cannot carry
npx bimlint check tests/cases.snapshot.json -c tests/bimlint.yaml   # console report
npx bimlint check model.ifc --phase LPH5 --discipline TGA -o report.json
npx bimlint snapshot model.ifc -o model.snapshot.json              # what the engine sees of a model
```

In the JSON report, `rules[]` has `applied`, `checked`, `passed`, `failed` per rule, and
`diagnostics[]` has `rule`, `element.id`, `subject`, `problem` and `message` per failure.
Exit code 0: no errors, 1: errors, 2: configuration error (the message says which file and why).
