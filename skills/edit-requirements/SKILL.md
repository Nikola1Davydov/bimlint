---
name: edit-requirements
description: >
  Reads and changes the BIM requirements of a project in bimlint.yaml: adds, changes, finds and
  reviews requirements (which element needs which property or parameter, with which values, from which phase),
  validates the file, and exports it as Excel, IDS and Revit shared parameters. Use when a folder has a
  bimlint.yaml, or when the user asks to add or change a BIM requirement, a Merkmal or a parameter that
  models must have.
---

# Working with BIM requirements (bimlint.yaml)

`bimlint.yaml` lists what a building model must contain. From it Bimlint makes an Excel table, an IDS file
and Revit shared parameters, and checks IFC models. People rely on every line: a value you guessed
becomes a parameter in Revit and an error in somebody's report.

Talk to the user in their language. Write `title` in the language the file already uses.

## How to work

1. **Read** `bimlint.yaml` first. See how it names things and which requirements exist already.
2. **Ask** for what is missing: the element, the property, its set, the allowed values. Do not guess them. If
   nobody can answer now, do the rest and leave that requirement out, with the question in your
   answer. You may assume what is easy to change later (severity, phase, wording): say so.
3. **Change** only what was asked, in the text of the file. Leave other requirements, comments, order and
   layout as they are.
4. **Validate:** `npx bimlint validate`. Fix every error (the message has the line) and look at every
   warning. Repeat until it is valid.
5. **Tell** the user briefly what changed: added, changed, removed, and what you assumed. The user
   reviews the change and decides; do not commit or export unless asked.

Without a terminal: return the changed requirements complete, in one YAML block, and say that they are not
validated. With the Bimlint MCP server: use its tools instead of the commands.

"Valid" means the file can be used. It does not mean a property has the name the models use: say which names you
could not confirm.

## Format

```yaml
bimlint: "0.1"
context: { phase: LPH3, discipline: ARC }   # default for checks; exports hold all phases
requirements:
  - id: door-fire-rating                    # lowercase words with hyphens; never change an existing id
    title: Türen haben eine Feuerwiderstandsklasse     # what for, as a person would say it
    source: { document: AIA Musterprojekt, section: "5.3.2", page: 31 }   # if there is a document
    severity: warning                       # error (default) | warning | info
    when: { phase: { from: LPH3 }, discipline: ARC }   # optional; phase also LPH3 or [LPH3, LPH5]
    for:
      class: IfcDoor                        # or a list; subclasses are included
      where: { Pset_DoorCommon.IsExternal: false }     # optional filter
    require:
      Pset_DoorCommon.FireRating: { dataType: IfcLabel, in: [T30, T60, T90] }
```

`title`, `id` and `for` are required, and one of `require` or `prohibited: true` (such elements must not exist).

**What can be required** (keys of `require` and `where`)

| Key | Meaning |
| --- | --- |
| `Set.Property` | a property: `Pset_WallCommon.LoadBearing`. Exactly one set, a dot, the name |
| `"@Name"` | an IFC attribute, in quotes |
| `material` | the name of a material |
| `classification` | `{ system: DIN 276, code: { pattern: "3[0-9]{2}" } }` |
| `partOf` | `{ class: IfcBuildingStorey }`: the element is on a storey |

**Which values**

| Value | Meaning |
| --- | --- |
| `{ dataType: IfcBoolean }` | filled in, any value of this type |
| `{ dataType: IfcLabel, in: [a, b] }` | one of |
| `{ dataType: IfcLengthMeasure, min: 800 mm, max: 2.5 m }` | bounds, with a unit |
| `{ dataType: IfcLabel, pattern: "T[0-9]+" }` | an XML Schema expression for the whole text |
| add `unique: true` | no two elements share the value |
| add `optional: true` | checked only if present |

Without `optional`, a missing or empty value is a problem too. Text is compared exactly: `T30`, `T 30` and `T30-RS`
are three values, so ask how the office writes them and what elements without the demand get (doors
with no fire rating, say). Units after a space: `mm cm m`, `m2`, `m3`, `kg`, `dB` is not one (use a
plain number). `unique` cannot be written to IDS; Bimlint still checks it.

Always give `dataType` for a property: it becomes the type of the Revit parameter, which cannot be changed later.
Text `IfcLabel`, yes/no `IfcBoolean`, whole number `IfcInteger`, number `IfcReal`, length
`IfcLengthMeasure`, area `IfcAreaMeasure`, volume `IfcVolumeMeasure`.

Common classes: `IfcWall`, `IfcDoor`, `IfcWindow`, `IfcSlab`, `IfcColumn`, `IfcBeam`, `IfcRoof`, `IfcStair`,
`IfcSpace` (rooms: number `"@Name"`, name `"@LongName"`), `IfcBuildingStorey`, `IfcDistributionElement` (building services).

The whole format: https://github.com/Nikola1Davydov/bimlint/blob/main/spec/v0.1/README.md

## Naming properties

- Use IFC's own property where one fits: `Pset_DoorCommon.FireRating`, `.AcousticRating`, `.IsExternal`,
  `.SelfClosing`; `Pset_WallCommon.LoadBearing`; and so on. If you are not sure it exists, say so.
- A property of the office or client goes into the set the file already uses for its own, or the one the document
  names, written exactly as there; spaces and umlauts are allowed (`Projekt.Lichte Breite`). If there is
  neither, ask for the set. Never make up a name that starts with `Pset_`.
- The export makes a new Revit parameter with the whole name, set included (`Projekt.Lichte Breite`). If the user
  says the office already has a parameter in Revit, tell them so. When the requirement is an IFC property and only
  the office's name differs, write the IFC property and connect the parameter with a mapping (skill `office-mapping`).
- Search the file before you add: the same property under two names is worse than a missing one.

## Rules

- Do not invent requirements, values, sources or thresholds. A gap is a question to the user.
- Loosen or remove a requirement when the user asks for it, never on your own so that a model passes.
- Change the severity of a requirement in this file with its own `severity:`.
- One requirement for each thing that can be missing, so a report says what is missing.
- Rules from profiles (`extends`) are not in this file. To change their severity here use `rules:`
  (`client/door-fire-rating: warning`, or `off`), and say so.
- Requirement documents (AIA, BAP) and models of real projects are confidential: do not send them anywhere.

## Commands

```bash
npx bimlint validate                                # is the file right? (-f json for tools)
npx bimlint export --lang de                        # Excel, IDS and Revit parameters into bimlint-export/
npx bimlint check model.ifc -o report.json          # check a model
npx bimlint skills                                  # other skills
```

This text is the skill `edit-requirements`. Other tasks have a skill of their own (`npx bimlint skills show <name>`): a whole AIA or BAP → `aia-to-profile`;
the office's own parameter names → `office-mapping`; explaining a report → `explain-report`.
