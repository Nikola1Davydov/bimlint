---
name: office-mapping
description: >
  Writes a Bimlint mapping (office.mapping.yaml) that tells the check where an office's models keep
  the properties a profile asks for: Revit or ArchiCAD parameter names and the names they arrive
  under in the office's IFC export. Works from a check report and a model snapshot (and, if given,
  a Revit shared parameter file), proposes each mapping with its evidence, and verifies it with a
  second check. Use when a check fails because properties are "missing" that the model has under
  other names, or when an office sets up Bimlint for its templates.
---

# Office mapping

Requirements use canonical names: the IFC name the client asks for (`Pset_WallCommon.FireRating`,
`ePset_Client.Anschlag`). Offices keep the same information under their own names: a shared parameter
`FW_Klasse`, a Revit property set `PSet_Revit_Type_Identity Data.Fire Rating`, an ArchiCAD property.
A mapping says, once per office, which of their names means which canonical property, so every
profile can be checked on the office's models without changing their templates first.

A mapping is a bridge, not the goal: the delivered IFC should carry the client's names, and the
mapping also documents what the export must write. Say so when you hand it over.

Talk to the user in their language; keep property names and file contents as they are.

## What a mapping can and cannot do

Read `references/mapping.md` first. In short (spec 7.5):

- `ifc:` lists other property names (`Set.Property`) in the IFC export. The check uses the first one an
  element has **when the canonical property is absent**. It does not apply when the canonical property
  is present but empty or a placeholder: then the export must change.
- `revit:` (name, shared parameter GUID, type or instance) and `archicad:` (name) record the parameter
  in the authoring tool. Adapters for those tools will read them; today they document the office
  standard and what the IFC export should write.
- A mapping renames; it never converts. It cannot turn `"ja"` into `true`, `F 90` into `F90`, mm
  into m, or a Revit `Function` value into `IsExternal`. It cannot point to an attribute
  (`@OverallWidth`), a classification or a material.
- A mapping must mean the same thing. Leaf width is not clear opening width; a room's `Area` from
  Revit is the net floor area only if the office's area rules say so. A mapping that only makes a
  check pass hides a missing requirement: worse than a failure.

## Inputs

1. The configuration and profile(s) the office is checked against (`bimlint.yaml`).
2. One or more models from the office's template, exported as the office exports for clients:
   `npx bimlint snapshot model.ifc -o model.snapshot.json`. More than one model, if available:
   names that differ between projects show where the template is not followed.
3. A check report of each model, from its snapshot (faster than reading the IFC again; the console
   report goes to /dev/null, exit code 1 only means requirements failed):
   `npx bimlint check model.snapshot.json -c bimlint.yaml -o report.json > /dev/null`. Keep its
   warnings (stderr).
4. If given: the Revit shared parameter file (`.txt`), the export's user-defined property set file,
   an ArchiCAD property list. They give GUIDs and the intended names.

## Workflow

### 1. First the export, then the names

A mapping fixes names. Before searching for names, rule out the causes a mapping should not cover:

- **Schema.** The check warns when the profile is written for another IFC schema than the model's.
  IFC2X3 exports write quantities as `BaseQuantities`, IFC4 as `Qto_*BaseQuantities`: export the
  schema the client asks for. Map to `BaseQuantities.*` only if the office cannot export it, and say
  that this is a bridge for that schema.
- **Export options.** A whole family of names missing on every element (all `Qto_*`, all
  `Pset_*Common`) is an export option switched off, not a naming question: the first item of the
  fix list.

If the office exports with a user-defined property set file, start from it: it already says which
Revit parameter fills which exported property.

```bash
npx bimlint mapping --from-revit-export psets.txt --shared-parameters shared.txt -c bimlint.yaml -o from-export.mapping.yaml
```

Which parameter fills a property is a fact of the export; what kind of parameter it is, the file does
not say. Take the entries asked by the requirements, resolve each `# confirm` and check every built-in
note, and search only for what it lists as not in the file.

### 2. Find where the rest is

```bash
python3 -I <this skill>/scripts/candidates.py a.report.json a.snapshot.json b.report.json b.snapshot.json --json candidates.json
```

One report and snapshot pair per model. For every property the reports have as `missing`, it lists the
failing elements' properties and attributes whose names resemble it (German and English synonyms;
the exact word ranks above a word inside a longer name), how many failing elements of each model
carry a real value, and the common values. It marks placeholders (a value equal to the parameter's
own name), candidates that only copy a better one ("same values as"), and attributes (not mappable).
A candidate is strong when it holds on every model.

Its last section lists properties that are exported under the canonical name but fail as `empty`,
`value` or `data-type` (placeholders apart). A mapping cannot help them: they go to the fix list,
with the parameter that feeds them (the same placeholder in a `PSet_Revit_*` property names it).

### 3. Decide each property

For each missing property, one of:

| Decision | When | Goes to |
| --- | --- | --- |
| **Map** | A candidate means the same, has values of the kind the requirement needs (boolean, number in the right unit, text from the allowed list), and is filled on the elements that need it | `ifc:` (and `revit:` / `archicad:`) |
| **Map, confirm** | Same meaning likely but not certain (which area, which width), or values need a check | the entry written but **commented out**, with `# confirm: …`; a question to the user. It becomes active when the user confirms, never before: an active unconfirmed mapping makes the check pass on a guess |
| **Fill** | The parameter is in the template but holds only placeholders or nothing | the fix list: fill it; map it afterwards if its name is not the canonical one |
| **Not mappable** | The candidate means something else, needs a conversion, or is an attribute | the fix list, with what the export or template must do |
| **Not in the model** | No candidate | the fix list: a parameter to add to the template |

Diagnostics of other kinds (classification, `partOf`, attributes, `prohibited-element`) are not a
mapping's business: leave them to the `explain-report` skill, or list them in one line.

Look at the values, not only the names: `samples` in the output. Check them against the requirement
(`expected` in the report's diagnostics): a boolean requirement needs booleans; a value list needs
values from the list; a quantity needs numbers (snapshots store SI units).

Ask the user about every "Map, confirm". Do not decide meaning alone when the evidence is a name.

### 4. Fill in the authoring-tool names

From the IFC name of a candidate (`references/mapping.md` has the patterns):

- `PSet_Revit_Type_<group>.<Name>` → `revit: { name: <Name>, binding: type }`;
  `PSet_Revit_<group>.<Name>` → `binding: instance`. The set name decides; the snapshot's `origin` only
  says where the IFC file attached the value (older Revit exports attach type sets to instances).
- A shared parameter is found by its GUID, so write it whenever the parameter is shared: the
  name can be renamed or exist twice. A shared parameter file gives the GUID: the `PARAM` line with that `NAME`. Use the GUID only from the
  file, never made up.
- Built-in parameters (Area, Volume, Fire Rating, Mark) have no GUID and their displayed name depends
  on the language of Revit: write `builtin` from the table in `references/mapping.md`
  (`revit: { builtin: DOOR_FIRE_RATING, binding: type }`), not the name.
- Categories may keep one property in different parameters (walls `Unconnected Height`, doors
  `Height`): write `revit` as a list, the first that gives a value is used. Never pick one and drop
  the rest.
- Office property sets (`Office_Wand.Feuerwiderstand`) usually come from a user-defined property set
  file of the export: its line names the Revit parameter.
- ArchiCAD: `ArchiCADProperties.<Name>` or the set the translator writes; `archicad: { name }`.

### 5. Write the mapping

`<office>.mapping.yaml` next to the project's `bimlint.yaml` (or in the office's shared folder):

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/Nikola1Davydov/bimlint/main/schemas/v0.1/mapping.schema.json
bimlint: "0.1"
mapping:
  properties:
    Pset_WallCommon.FireRating:
      revit: { guid: 3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90, name: FW_Klasse, binding: type }
      ifc: [Office_Wand.Feuerwiderstand]    # 57 of 57 walls (Projekt A), 112 of 115 (Projekt B)
    # Qto_SpaceBaseQuantities.NetFloorArea:  # confirm (F1): Revit computes room areas at wall finish = NRF?
    #   revit: { name: Area, binding: instance }
    #   ifc: [PSet_Revit_Dimensions.Area]   # 290 of 290 spaces
```

One entry per canonical property; list several `ifc:` names when the office's models differ (old and
new template), most common first. Comment each entry with its evidence (`# 269 of 269 spaces`) or what
is to be confirmed. Then reference it from `bimlint.yaml`: `mapping: ./office.mapping.yaml`.

### 6. Verify

Run the check again with the mapping (confirmed entries only) and compare with the first report:

```bash
npx bimlint check model.snapshot.json -c bimlint.yaml -o report.mapped.json > /dev/null
```

- Every mapped property: its `missing` diagnostics are gone, on every model. Compare `passed` per rule
  in `rules[]`; `summary.elementsPassed` may not move when the same elements fail other rules.
- The report does not say which `ifc:` name was read. With several names for one property, check in
  the snapshot which of them the passing elements have.
- New `value` or `data-type` diagnostics on a mapped property mean the values do not fit: the
  mapping found the data but its form is wrong (text instead of boolean, another value convention).
  Keep the mapping only if the user agrees the form is a separate fix; otherwise remove it.
- Spot-check three elements per mapped property in the snapshot: the value the check now reads is
  the one a person would expect.

### 7. Hand over

Tell the user, in a short table: canonical property → office name, how many elements it covers per
model, decision (mapped, to confirm, fill, not mappable, not in the model), and the questions for
the entries to confirm. Then the **fix list**: what the
template or the IFC export must change so the delivered model carries the client's names without a
mapping (export user-defined property sets, a new parameter, a value list). If asked, write it as
`office.mapping.md` next to the mapping.

## Rules

- Never map by name alone: show values and coverage for every mapping.
- Never map to make a check pass when the meaning differs; say what is missing instead.
- Never invent a GUID, a parameter name or a property set: take them from the snapshot or the files.
- Do not change the profile or the requirements: canonical names stay as the client wrote them.
