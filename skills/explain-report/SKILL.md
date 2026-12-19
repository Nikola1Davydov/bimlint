---
name: explain-report
description: >
  Explains a Bimlint report (report.json from `bimlint check -o report.json`, or SARIF from `--sarif`):
  what it says about the model in plain words, which causes lie behind the problems, and what to
  change in Revit, ArchiCAD or the IFC export to fix them, most effective first. Use when the user
  shares a Bimlint report or its console output, or asks why a check failed, what to fix first, or
  how to explain a result to a project manager or client.
---

# Explain a Bimlint report

A report lists problems per rule and element. A coordinator needs the opposite view: the few
**causes** behind hundreds of problems, and for each the one change that fixes it. One wrong export
setting can make 600 doors fail; one missing room number makes one room fail. Find the first kind
first.

Talk to the user in their language. Keep rule ids, property names, element ids and menu names as
they are.

## Inputs

- The report: `report.json` (preferred) or a `.sarif` file. Console output is enough for a summary
  but has no `actual` values; ask for the JSON if causes are unclear:
  `npx bimlint check model.ifc -o report.json`.
- If available: the model (`model.ifc`) or its snapshot (`npx bimlint snapshot model.ifc -o
  model.snapshot.json`), the `bimlint.yaml` and the profile. They tell a modelling problem from an
  export problem and from a wrong rule.
- Which authoring tool and version produced the IFC: the header of the IFC file (`head -20 model.ifc`).
  `FILE_NAME` has seven fields: name, time stamp, author, organization, **preprocessor version**,
  **originating system**, authorization. The authoring tool is in one of the two marked fields, a
  post-processor (an optimizer, a converter) sometimes in the other: read both. Or ask. The report's
  `model.source` names the Bimlint reader, not the authoring tool.

## Workflow

### 1. Read the frame

From the report: `model` (name, IFC schema), `context` (phase, discipline), `profiles` (id,
version), `summary`, `rules` and `classes`. Say in one or two sentences what was checked against what.

- A rule with `applied: false` (and its `reason`) was not checked; a rule with `checked: 0` found no
  elements to check. Neither says anything about the model: say so when it matters (a missing
  `context.phase` skips every rule with a phase).
- `classes` shows which kinds of elements passed. "524 of 3299 passed" can mean that only furniture
  and openings, which few rules check, passed; say which classes pass and which do not.
- Compare the model's IFC schema (`model.schema`) with the profile's (`ifc` in its `profile.yaml`;
  the check also warns about it on stderr). A profile written for IFC4 checked on an IFC2X3 model
  fails on names IFC2X3 exports do not use (`Qto_*` quantity sets, some classes): a cause of its own.
- Note where the model comes from. A model made for another country or standard (US OmniClass,
  English names, another client's property sets) checked against a German profile fails on almost
  everything for that reason alone: say it first, so the numbers are not read as bad modelling.

### 2. Aggregate, do not read line by line

Reports have thousands of diagnostics. Use a script (`jq`, Python) and group by:

1. `rule` × `problem` × `subject`, with the count of elements;
2. within each group, the distinct `actual` values with counts (the most telling field);
3. the element classes (and names, which often carry the type) involved;
4. the `expected` values, also for `missing` groups: an allowed-values list with a misspelling or a
   value no element can have is a question for the profile, even before any value is entered.

```bash
# groups: rule, problem, subject, count
jq -r '.diagnostics[] | [.rule, .problem, .subject] | @tsv' report.json | sort | uniq -c | sort -rn
# distinct actual values of one rule
jq -r '.diagnostics[] | select(.rule=="bund/door-fire-rating") | .actual | tostring' report.json | sort | uniq -c
# what the model has for one element (snapshot: elements[] with id, class, predefinedType,
# attributes, properties keyed "Set.Property", classifications, materials, partOf)
jq '.elements[] | select(.id=="1qc5HjZvrCsga38tqxQ3VC")' model.snapshot.json
# property names of a class that look like what is missing
jq -r '.elements[] | select(.class=="IfcDoor") | .properties // {} | keys[]' model.snapshot.json | sort | uniq -c | grep -i -E 'fire|width|swing|hand'
```

For SARIF, the same fields are in `runs[0].results[]`: `ruleId`, `properties` (problem, subject,
expected, actual), `locations[0].logicalLocations[0].fullyQualifiedName` (element id); suppressed
results have `suppressions`.

### 3. Find the cause of each group

Use `references/causes.md`: it lists, per `problem`, the usual causes and how to tell them apart.
The strongest signals:

- **Share of failing elements.** A rule that fails on (nearly) every element it checks points to the
  export, the mapping or the rule itself, not to the modelling. A rule that fails on a few points to
  those elements.
- **The `actual` values.** One wrong value repeated (`"F 90"`, `"ja"`) is a convention or a type
  parameter; many different wrong values are manual input; values 1000× off are units.
- **The snapshot.** For `missing`: does the element have the information under another name
  (another property set, a different spelling, a Revit parameter name, another language)? Search the
  properties **and the attributes** by the property name without its set, case-insensitive, and by
  meaning (Anschlag: handing, swing; Türöffnungsbreite: width, `OverallWidth`). If found and it means
  the same, the fix is the export mapping or a `mapping` entry in Bimlint, not the model. If it only
  looks similar (the leaf width is not the clear opening width), say so: a mapping would make the
  check pass without meeting the requirement.
- **Placeholders.** A value equal to the parameter's own name (`"Fire Rating"`, `"OperationType"`) is
  a template placeholder, not data: common in models made from COBie or GSA templates. Count them as
  empty for the explanation.

When the cause is the rule (wrong property set, a threshold the AIA does not state, a contradiction
with another rule), say so plainly: that is a question for whoever maintains the profile, and the
model should not be changed to satisfy a wrong rule.

### 4. Say how to fix it

For each cause: where in the tool, what to change, and how many problems it removes. One cause is
one place to fix: two rules fixed by the same export setting are one cause; one rule that needs a
parameter filled and an export setting changed is two.
`references/tools.md` has the places in Revit, ArchiCAD and their IFC exporters. Menu names change
between versions: give the path you know and say "in recent versions"; do not invent dialog names.

### 5. Write the answer

Two parts, in this order:

1. **For the project** (3–5 sentences, no jargon): what was checked, how much complies (from
   `summary`: `elementsPassed` of `elementsChecked`, errors and warnings), what the main gap is, and
   whether the delivery is blocked (errors) or only has warnings.
2. **For the coordinator**: a table of causes. Order: causes with errors before causes with only
   warnings (errors block the delivery), and within each, most problems removed per change first.

   | # | Cause | Severity | Rules | Elements | Problems | Fix (where) | Example element |
   | --- | --- | --- | --- | --- | --- | --- | --- |

   Then, per cause, a short paragraph: evidence (counts, `actual` values), the fix, how to verify it
   (re-export and `bimlint check` again). List elements in full only when there are a few; otherwise
   give two or three ids and the filter to find the rest (class, type name, storey).

If suppressed problems exist (`suppressed`), mention how many and by which reasons: they are accepted,
not fixed. If the user asks for a file, write the answer as Markdown next to the report.

## Rules

- Say only what the report and the model show. "0 errors" means the checked requirements are met,
  not that the model is complete or correct (spec 9.4): never say "the model is fine".
- Do not propose to switch off rules, add exceptions or a baseline to make a report green. They are
  for agreed deviations and legacy problems; mention them only as that, and only if the user asks.
- Do not change the profile or the model yourself; propose the change.
- Mark guesses as guesses: "probably the export setting X; check whether…".
