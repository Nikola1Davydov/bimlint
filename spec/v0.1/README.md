# Bimlint specification, version 0.1 (draft)

Bimlint checks building models against information requirements. Requirements are plain data files,
grouped into versioned **profiles**; a project **configuration** combines profiles, sets severities and
the project context; an **adapter** turns a model into a neutral list of elements; the **engine**
applies the requirements and writes a **report**.

The layers and principles this specification serves are in [`docs/architecture.md`](../../docs/architecture.md).

This document is normative where it says MUST, MUST NOT, SHOULD and MAY. The JSON Schemas in
[`schemas/v0.1`](../../schemas/v0.1) are part of it: a document that the schema rejects is invalid.
The decisions behind the rules are in [`docs/adr`](../../docs/adr).

Status: **draft**. Everything may still change until 1.0. Changes go through an ADR.

## Contents

1. [Terms](#1-terms)
2. [Documents](#2-documents)
3. [Model snapshot](#3-model-snapshot)
4. [Requirements](#4-requirements)
5. [Values and comparison](#5-values-and-comparison)
6. [Profiles](#6-profiles)
7. [Configuration](#7-configuration)
8. [Evaluation](#8-evaluation)
9. [Report](#9-report)
10. [IDS](#10-ids)
11. [Conformance](#11-conformance)
12. [Open questions](#12-open-questions)

## 1. Terms

| Term | Meaning |
| --- | --- |
| Element | One object of the model: a wall, a door, a space. Has an IFC class, attributes and properties. |
| Snapshot | The elements of one model, as an adapter delivers them ([3](#3-model-snapshot)). |
| Adapter | A program that reads a model (an IFC file, an open Revit document) and produces a snapshot. |
| Requirement | What elements of some kind must have, in some project context ([4](#4-requirements)). |
| Rule | A requirement as the engine runs it, with its id `prefix/requirement-id` and its effective severity. |
| Profile | A named, versioned set of requirements, usually one client's ([6](#6-profiles)). |
| Configuration | `bimlint.yaml` of a project: profiles, context, severities, overrides ([7](#7-configuration)). |
| Context | Where the project stands: phase, discipline. Decides which requirements apply. |
| Diagnostic | One problem of one element against one rule ([9](#9-report)). |

## 2. Documents

| Document | File name | Schema |
| --- | --- | --- |
| Configuration | `bimlint.yaml` | `config.schema.json` |
| Profile | `profile.yaml` | `profile.schema.json` |
| Requirements | `*.requirements.yaml` | `requirements.schema.json` |
| Mapping | `*.mapping.yaml` | `mapping.schema.json` |
| Exceptions | `*.exceptions.yaml` | `exceptions.schema.json` |
| Baseline | `*.baseline.json` | `baseline.schema.json` |
| Snapshot | `*.snapshot.json` | `snapshot.schema.json` |
| Report | `*.report.json` | `report.schema.json` |

Every document starts with `bimlint: "0.1"`, the version of this specification.

People and language models write the YAML documents; programs write the JSON documents. A YAML
document MAY also be written as JSON. Unknown keys are errors everywhere, so a misspelt key never
passes silently.

### 2.1 YAML rules

Implementations MUST read YAML 1.2 with these restrictions and reject a file that breaks them:

- one document per file;
- no anchors (`&a`), aliases (`*a`), merge keys or tags (`!!str`, `!custom`);
- no duplicate keys in a mapping.

### 2.2 Types come from the schema, not from YAML

A plain (unquoted) scalar is **text**, with one exception: `null`, `~` and an empty value are null.
The schema then gives each field its type:

- a field of type boolean accepts the text `true` or `false`;
- a field of type integer or number accepts a decimal numeral;
- every other field keeps the text.

So `country: NO` is the text `NO`, and `version: 1.10` is the text `1.10`. Quoting is never needed for
the type, only where YAML syntax needs it (a value that starts with `@`, `*`, `&`, `{`, a `: ` inside, …).

Literal values inside constraints (`equals`, `in`, a shorthand value, `min`, `max`, …) stay text until
they are compared with a value of the model; [5.1](#51-typing-of-literals) says how they are typed then.

## 3. Model snapshot

A snapshot is what the engine sees of a model. It is deliberately small: whatever an adapter can
read from an IFC file or an authoring tool, normalised to the same shape.

```json
{
  "bimlint": "0.1",
  "model": { "schema": "IFC4", "name": "Office building" },
  "elements": [
    {
      "id": "2Xk9pQ3r85Hv0mLwYt1aBc",
      "class": "IfcWall",
      "predefinedType": "SOLIDWALL",
      "attributes": { "Name": "IW 24 Beton" },
      "properties": {
        "Pset_WallCommon.LoadBearing": true,
        "Pset_WallCommon.FireRating": { "value": "REI90", "dataType": "IfcLabel", "origin": "type" },
        "Pset_WallCommon.ThermalTransmittance": { "value": 0.24, "unit": "W/(m2·K)" }
      },
      "classifications": [{ "system": "DIN 276", "code": "331" }],
      "materials": ["Beton C30/37"],
      "partOf": [{ "id": "0eA6m4fELI9QBIhP3wiLAp", "relation": "contained" }]
    }
  ]
}
```

An adapter MUST deliver:

| Field | Rule |
| --- | --- |
| `id` | Stable between exports of the same model: the IFC `GlobalId`, the Revit `UniqueId`. |
| `class` | The IFC class of the element in the schema of the model. An authoring tool's category is mapped to an IFC class (mapping `classes`, or the tool's IFC export settings). |
| `attributes` | IFC attributes by their IFC name (`Name`, `Description`, `ObjectType`, `Tag`, `OverallWidth`, …). |
| `properties` | **Effective** properties, keyed `PropertySet.Property`: the values of the element's type, replaced by the element's own values where it has them. `origin` MAY say where a value came from. Quantities (`Qto_*`) are properties too. |
| `partOf` | The **direct** relations to the elements it is part of: `contained` (IfcRelContainedInSpatialStructure), `aggregated` (IfcRelAggregates), `group` (IfcRelAssignsToGroup, e.g. an IfcZone), `nested` (IfcRelNests), `fills` (IfcRelFillsElement from a door or window to its opening, and IfcRelVoidsElement from the opening to the element it voids, so a door is part of its wall). Every element named here is itself an element of the snapshot: storeys, buildings and zones are elements too. |
| values | Measures in **SI units** (metre, square metre, W/(m²·K), radian, …). `unit` names the SI unit and is informative. |

A property that the element does not have is absent from `properties`. A property that exists
without a value has the value `null`.

An adapter for IFC files ([`packages/ifc`](../../packages/ifc)) makes every object of the model an
element (products, spatial elements, groups such as zones, and the project), with its direct IFC
attributes, the properties and quantities of its type replaced by its own, and its measures
converted from the model's units to SI.

`native` holds tool data an adapter wants to keep (`revit:elementId` to select an element later).
Requirements never read it.

## 4. Requirements

```yaml
requirements:
  - id: wall-fire-rating
    title: Load-bearing walls have a fire rating
    source: { document: AIA, section: "4.2" }
    severity: error
    when:
      phase: { from: LPH3 }
    for:
      class: IfcWall
      where:
        Pset_WallCommon.LoadBearing: true
    require:
      Pset_WallCommon.FireRating:
        pattern: "(F|REI)[0-9]{2,3}"
```

| Key | Required | Meaning |
| --- | --- | --- |
| `id` | yes | Unique within its profile. Lowercase words with hyphens. |
| `title` | yes | One line, the requirement as a person would say it. |
| `description` | | Longer explanation. |
| `source` | | Where the requirement comes from: `document`, `edition`, `section`, `page`, `url`. Point to the document; do not copy its text. |
| `severity` | | `error` (default), `warning` or `info`. |
| `when` | | The context in which it applies ([4.4](#44-when)). Without `when` it always applies. |
| `for` | yes | Which elements it is about ([4.1](#41-for-the-selector)). |
| `require` | one of | What those elements must have ([4.2](#42-conditions)). |
| `prohibited: true` | one of | Elements that match `for` must not exist. |
| `message` | | The text of every diagnostic of this requirement, instead of the generated one. |

### 4.1 `for`: the selector

| Key | Meaning |
| --- | --- |
| `class` | An IFC class or a list of them. **Subtypes are included**: `IfcWall` selects `IfcWallStandardCase` too. The hierarchy is the one of the model's IFC schema. A class the schema does not have (`IfcBuildingElement` in IFC4X3) selects only elements of exactly that class, and an implementation SHOULD warn. |
| `exactClass` | `true`: only the named classes, no subtypes. |
| `predefinedType` | A predefined type or a list of them. Compared with the element's `predefinedType`; `USERDEFINED` elements compare by their `ObjectType`. |
| `where` | Conditions ([4.2](#42-conditions)); the element is selected only if all of them hold. |

### 4.2 Conditions

`where` and `require` are maps of conditions. The key says what is checked:

| Key | Checks |
| --- | --- |
| `Pset_WallCommon.FireRating` (contains a dot) | The property `FireRating` of the property set `Pset_WallCommon`. The text before the first dot is the property set. |
| `"@Name"` (starts with `@`) | The IFC attribute `Name`. |
| `classification` | `{ system, code }`: the element has a classification reference in `system` whose code matches `code`. |
| `material` | The element has a material whose name matches. |
| `partOf` | `{ class, predefinedType?, relation? }`: the element is part of an element of that class (subtypes included), directly or through a chain of relations. With `relation`, only that relation counts, through a chain of it, except `contained`: the element's **container** is of that class, where the container is the spatial element the element is contained in or, for a part of an aggregate that is not contained itself, the container of the aggregate (IFC contains the whole, not its parts). The container's own place in the spatial structure does not count: a wall contained in a storey is not `contained` in the building. `partOf: { class: IfcBuildingStorey }` — the element is on a storey. |

The value is a constraint ([4.3](#43-constraints)). All conditions of a map must hold.

Under `where`, a condition on a property the element does not have does not hold. `unique` belongs
to `require`; under `where` it is a configuration error.

Under `require`, a condition is a requirement: the property MUST be present and not empty
([5.2](#52-empty-values)), and its value MUST satisfy the constraint, unless the constraint says
`optional: true` (check the value only if present) or `prohibited: true` (the property must not be
present).

### 4.3 Constraints

| Form | Meaning |
| --- | --- |
| empty value, `null` or `{}` | Present and not empty (no value check). |
| a scalar: `true`, `REI90`, `3` | Equals. |
| a list: `[REI30, REI60, REI90]` | One of. |
| `{ equals: v }` | Equals. |
| `{ in: [a, b] }` | One of. |
| `{ pattern: "…" }` | The whole value matches the XML Schema regular expression ([5.4](#54-patterns)). |
| `{ min, max, minExclusive, maxExclusive }` | Bounds; numbers MAY carry a unit: `900 mm` ([5.3](#53-units)). |
| `{ minLength, maxLength }` | Length of a text value, in characters. |
| `{ dataType: IfcLabel }` | The value has this IFC data type (the snapshot's `dataType`). When the snapshot gives none, the kind of the value must fit: a boolean for `IfcBoolean` and `IfcLogical`, a number for measures, `IfcReal` and `IfcInteger`, text for the rest. |
| `{ optional: true }` | Under `require`: check only when present; an empty value counts as absent. |
| `{ prohibited: true }` | Under `require`: must not be present. |
| `{ unique: true }` | Under `require`: no other element that the rule checks in the model has the same value ([8](#8-evaluation)). Values compare after typing; text compares exactly. |

The keys of one object combine with AND: `{ min: 0.9 m, max: 2.5 m }`.

### 4.4 `when`

| Key | Meaning |
| --- | --- |
| `phase` | A phase (`LPH3`), a list (`[LPH3, LPH4]`) or a range in the order of the phase scheme (`{ from: LPH3 }`, `{ from: LPH3, to: LPH5 }`, both ends included). |
| `discipline` | A discipline code or a list of them. Codes are free text; a profile MAY list the allowed ones. |

A requirement with `when` applies only if the context ([7.2](#72-context)) meets every key. If the
context has no value for a key that `when` uses, the requirement does not apply; the report lists it
as skipped and an implementation SHOULD warn that the context is incomplete.

Phase schemes: `hoai` (built in: `LPH1` … `LPH9`) or an ordered list of codes in the profile
(`phaseScheme: [S0, S1, S2, S3, S4]`).

## 5. Values and comparison

### 5.1 Typing of literals

A literal of a constraint is typed by the model value it is compared with:

| Model value | The literal is read as | A literal that cannot be read so |
| --- | --- | --- |
| boolean | `true` / `false`, any letter case | does not match |
| number | a quantity ([5.3](#53-units)) | does not match |
| text | the text as written | — |

Text comparison is exact: letter case and spaces count. Numbers are equal when they differ by at most
1e-6 of the larger magnitude (the tolerance of IDS).

### 5.2 Empty values

A value is empty when it is `null`, the empty text or text of only white space. Under `require`, an
empty value is reported as `empty`, not checked against the constraint.

### 5.3 Units

A number in a constraint MAY carry a unit after a space: `900 mm`, `0.28 W/(m2·K)`. The engine
converts it to the SI unit before comparison. A number without a unit is taken as SI.

| Quantity | Units (SI first) |
| --- | --- |
| Length | `m`, `mm`, `cm`, `km` |
| Area | `m2`, `mm2`, `cm2` (also `m²`) |
| Volume | `m3`, `cm3`, `l` (also `m³`) |
| Mass | `kg`, `g`, `t` |
| Plane angle | `rad`, `deg` (also `°`) |
| Force | `N`, `kN` |
| Pressure | `Pa`, `kPa`, `MPa`, `N/mm2` |
| Thermal transmittance | `W/(m2·K)` (also `W/(m2K)`, `W/(m2*K)`, `W/(m²·K)`) |
| Time | `s`, `min`, `h` |

When the model value names a unit of another quantity than the constraint (`mm` against a value in
W/(m²·K)), the configuration is wrong: the engine reports a configuration error, not a diagnostic.

### 5.4 Patterns

Patterns are XML Schema regular expressions, as in IDS: they match the whole value, without `^` and
`$`. Implementations translate them to their own regex engine. A pattern that is not a valid XML
Schema expression is a configuration error.

## 6. Profiles

A profile is a folder with `profile.yaml`:

```yaml
bimlint: "0.1"
profile:
  id: "@de/bim-deutschland-muster-aia"
  prefix: bimde
  version: 1.2.0
  title: Muster-AIA BIM Deutschland
  publisher: BIM Deutschland
  source: { document: Muster-AIA, edition: "2024" }
  status: community          # community | verified | official
  license: CC-BY-4.0
  ifc: [IFC4, IFC4X3_ADD2]
  phaseScheme: hoai
include:
  - requirements/*.requirements.yaml
```

- `prefix` names the rules of the profile: requirement `wall-fire-rating` becomes rule
  `bimde/wall-fire-rating`.
- `include` lists requirement files, relative to `profile.yaml`; `*` matches within one folder.
  `requirements` MAY also hold requirements inline.
- `extends` lists profiles this one builds on ([7.1](#71-extends)). Their rules keep their own prefix.
- `version` follows semantic versioning **of the profile**: a new requirement or a stricter one is
  a minor change at least; removing or loosening one is a major change. `source.edition` is the
  edition of the source document and changes independently.
- `status`: `community` (written by anyone), `verified` (checked on real models by its maintainers),
  `official` (published by the issuer of the source document).
- `ifc` lists the IFC schemas the profile is written for. Schemas compare without their addendum
  (`IFC4X3_ADD2` is `IFC4X3`). When the model's schema is not in the list, an implementation SHOULD
  warn: names differ between schemas (IFC2X3 exports write `BaseQuantities` where IFC4 has
  `Qto_*BaseQuantities`), so failures may come from the schema, not from the model.

## 7. Configuration

```yaml
bimlint: "0.1"
extends:
  - "@de/bim-deutschland-muster-aia@1"
  - { profile: ./office-standard, as: office }
context:
  phase: LPH3
  discipline: ARC
rules:
  bimde/wall-external-u-value: warning
  office/*: info
overrides:
  - for: { class: IfcWall, where: { "@Name": { pattern: "Temp.*" } } }
    rules: { bimde/wall-fire-rating: off }
requirements: []              # project-only requirements, prefix "local"
mapping: ./revit.mapping.yaml
exceptions: ./bimlint.exceptions.yaml
baseline: ./bimlint.baseline.json
```

### 7.1 `extends`

An entry is a path (`.`, `..`, or starts with `./`, `../` or `/`: a profile folder or a `profile.yaml`) or a
registry id (`@scope/name@range`). How registry ids are resolved is not part of 0.1; an
implementation MAY resolve them from a folder of profiles. `as` replaces the prefix of the profile's
own rules. Two profiles with the same prefix are a configuration error, as is a cycle of `extends`.

### 7.2 Context

`context` gives `phase` and `discipline` (and MAY give other keys for later use). Command-line
options of an implementation override it.

### 7.3 Severity

The severity of a rule for an element is decided in this order; the last that applies wins:

1. the requirement's `severity` (default `error`);
2. `rules` of the configuration: first entries with `*`, then exact rule ids;
3. `overrides`, in their order, for elements that match their `for`.

`off` switches a rule off. A rule that is off for an element produces no diagnostic for it.

### 7.4 Project requirements

`requirements` and `include` of the configuration add requirements of this project only. Their prefix
is `local`.

### 7.5 Mapping

A mapping says how properties are named in authoring tools and in IFC exports. Adapters use
`revit`, `archicad` and `classes` to build the snapshot. The engine uses `ifc`: when an element lacks
a canonical property but has one of its `ifc` names, the value of that name is used, and the
diagnostic still names the canonical property. Requirements always use canonical names
([ADR-0003](../../docs/adr/0003-canonical-property-names.md)).

`revit` names a parameter in one of three ways, or lists several. An adapter for Revit finds it so:

| Field | The parameter | Found by |
| --- | --- | --- |
| `guid` | a shared parameter | its GUID alone. `name` is for people: a parameter of that name with another GUID is a different parameter, and an adapter SHOULD warn about it, never use it. |
| `builtin` | a built-in parameter | its `BuiltInParameter` name (`DOOR_FIRE_RATING`, `ALL_MODEL_MARK`): the same in every language of Revit, where the displayed name is not. |
| `name` only | a project or family parameter without a GUID | its name. When an element has more than one parameter of that name, the adapter SHOULD warn and use none. |

`guid` and `builtin` exclude each other. `binding` says where the value is: `instance` only on the
element, `type` only on its type; without it the element's own value, otherwise its type's (the
effective property of [3](#3-model-snapshot)). A parameter that is not found is an absent property.

A list names alternatives, for a property that different categories keep in different parameters.
The adapter tries them in order for each element and uses the first that gives a value; one that the
element does not have, or has without a value, is passed over. When none gives a value, the property
is absent.

```yaml
Pset_Office.Height:
  revit:
    - { name: Unconnected Height }   # walls
    - { name: Height }               # doors, windows
```

### 7.6 Exceptions and baseline

An exception (`*.exceptions.yaml`) names a rule, elements and a reason; diagnostics of that rule on
those elements are suppressed. `until` MAY end an exception; after that date it no longer applies.

A baseline (`*.baseline.json`) lists diagnostic fingerprints ([9.3](#93-fingerprint)). Diagnostics
whose fingerprint is in the baseline are suppressed. It lets a project with many old problems adopt
Bimlint and fail only on new ones.

Suppressed diagnostics are listed in the report under `suppressed`, never silently dropped: one
entry per rule, element and reason.

## 8. Evaluation

For a configuration and a snapshot, an implementation MUST produce the diagnostics that this
procedure produces; it MAY compute them in any order.

1. Load the configuration, its profiles (recursively) and their requirements; validate every
   document against its schema. Any problem is a configuration error.
2. For each rule, decide whether it applies in the context ([4.4](#44-when)). Rules that do not apply
   are listed as skipped with the reason `phase` or `discipline`; rules switched off in `rules` with
   the reason `off`, unless an override switches them on for some elements. A context phase that
   is not in the phase scheme of a rule with a phase range is a configuration error.
3. For each applying rule and each element:
   1. The element is selected if its class matches `for.class` (with subtypes unless `exactClass`),
      its predefined type matches `for.predefinedType`, and every `for.where` condition holds.
   2. Decide the severity for the element ([7.3](#73-severity)); if `off`, go to the next element.
   3. If the rule is `prohibited`, report the element: problem `prohibited-element`, subject null.
   4. Otherwise check each `require` condition, in the order written, and report each that fails
      with its problem. A condition gives at most one diagnostic per element; its checks run in the
      order presence, empty, data type, value, and the first that fails is reported:

      | Problem | When |
      | --- | --- |
      | `missing` | The property, attribute, classification or material is absent. |
      | `empty` | Present but empty ([5.2](#52-empty-values)). |
      | `data-type` | `dataType` is given and differs. |
      | `value` | The value does not satisfy the constraint. |
      | `prohibited-property` | `prohibited: true` and the property is present. |
      | `not-part-of` | The element is not part of an element that `partOf` names. |

   5. After all elements: for each `require` condition with `unique: true`, collect the values of
      the elements the rule checks, leaving out missing and empty ones. Report each element whose
      value occurs more than once: problem `duplicate`, `actual` the value. A duplicate makes every
      element that has the value fail, not only the second one: the model does not say which is
      wrong. An element that already failed the condition gets no `duplicate` for it.

4. Remove diagnostics suppressed by an exception or the baseline, and list them as suppressed.
5. Count compliance ([9.2](#92-compliance)).

## 9. Report

A report answers three questions: what was checked against which requirements, how much of the
model complies, and which elements must change. The first two are for people who do not work in
the model (a project manager, the client); the third is for the coordinator.

`bimlint`, `summary` and `diagnostics` are required; the other parts are optional.

| Part | Content |
| --- | --- |
| `profiles` | Every profile used, with its **exact version** and prefix: the result can always be traced to the requirements it was checked against. |
| `context` | The phase and discipline of the check. |
| `summary` | Elements in the model, checked, passed; rules applied and skipped; diagnostics by severity; suppressed. |
| `rules` | Per rule: title, severity, applied or why not, and its compliance counts. |
| `classes` | Per IFC class of the model: elements checked and passed. |
| `diagnostics` | The problems ([9.1](#91-diagnostics)). |
| `suppressed` | Problems hidden by an exception or the baseline, with the reason. |

Exit codes of a command-line implementation: `0` no errors; `1` at least one error; `2` a
configuration or usage error. Formats other than JSON (console, SARIF, BCF, HTML) are views of the
same report. A human-readable view (HTML, PDF) MAY lead with compliance in plain words —
"1 of 3 load-bearing walls has a valid fire rating (33 %)" — before the list of problems.

### 9.1 Diagnostics

A diagnostic has `rule`, `severity`, `element` (`id`, `class`, `name`), `subject`, `problem`,
`expected` (the constraint), `actual` (the value found, if any), `message`, `source` and
`fingerprint`.

`message` is for people. An implementation MAY write it in the language the user chooses (the
reference implementation: English, German); everything else in a diagnostic, the fingerprint
included, does not depend on the language. A requirement's own `message` is used as written.

### 9.2 Compliance

Compliance counts are optional. A report that gives them counts them like this:

- A rule **checks** an element when the rule applies, selects the element, and is not off for it.
- For a rule, `checked` = elements it checks; `failed` = those with at least one reported diagnostic
  of the rule; `suppressed` = those whose diagnostics of the rule were all suppressed; `passed` = the
  rest. `passed + failed + suppressed = checked`.
- An element is **checked** when at least one rule checks it, and **passed** when it is checked and
  has no reported diagnostic. Suppressed diagnostics do not make an element fail.
- `classes` counts checked and passed elements by the element's own class (`IfcWallStandardCase`
  and `IfcWall` apart); views MAY group them.

Percentages are derived (`passed / checked`) and not stored.

### 9.3 Fingerprint

The fingerprint identifies a diagnostic across runs: the first 16 hexadecimal digits (lowercase) of
the SHA-256 of `rule`, `element.id` and `subject` (empty text when null), joined by a line feed
(`\n`), in UTF-8. It does not change when the value changes, so a baseline keeps suppressing a
problem until it is fixed.

### 9.4 What a report claims

A report claims exactly this: every rule it lists as applied was evaluated, by the procedure of
[section 8](#8-evaluation), on every element of the **snapshot** that the rule selects; an element
it checked without a diagnostic of the rule satisfies the rule's conditions **as the snapshot shows
them**. Everything else is an assumption, and a report, its views and its users SHOULD NOT claim
more:

- **The snapshot is not the model.** The adapter that made it is trusted. The IFC adapter
  ([section 3](#3-model-snapshot)) reads the file with web-ifc and converts measures with the units
  it finds in the project; relationship objects, property sets and type objects are not elements
  (a rule for `IfcRoot` checks objects only), geometry is not read, and properties other than
  single values, enumerated values and quantities (bounded, list, table, reference and complex
  properties) are absent, so a requirement on them reports them as missing.
- **A rule that checked no element says nothing.** `checked: 0` is not a pass; views show it as
  "no elements to check", not as compliance.
- **A profile is a translation.** A requirement says what its `source` says only as far as its
  author translated it; the source document governs. Requirements that data cannot express are not
  in the profile at all.
- **Suppressed problems are still problems.** Exceptions and the baseline hide them from the result,
  and the report lists them (`suppressed`).
- **One model cannot show history.** Whether an id is stable between exports, or a value changed
  since the last delivery, is not checked.

The reference engine also trusts the tables it is built from: the IFC class hierarchies and defined
types generated from the EXPRESS schemas, the units of [5.3](#53-units), and its translation of XML
Schema patterns to JavaScript expressions. It is tested two ways: against the conformance cases
([section 11](#11-conformance)), and against an independent implementation of IDS, the IDS checker of
IfcOpenShell (ifctester), on the same IFC files ([`tools/ids-crosscheck`](../../tools/ids-crosscheck)):
for every rule that IDS can carry, both must select the same elements and fail the same ones, or the
difference is documented there.

### 9.5 SARIF

A SARIF 2.1.0 view ([OASIS](https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html)) lets
code scanning, editors and CI systems show the diagnostics. It is one log with one run:

| Report | SARIF |
| --- | --- |
| `rules[]` | `tool.driver.rules[]`: `id`, title as `shortDescription`, source URL as `helpUri`, severity as `defaultConfiguration.level`; a rule that does not apply has `enabled: false` |
| diagnostic | result: `ruleId`, level (`error`, `warning`, `info` → `note`), message, `partialFingerprints["bimlint/v1"]` = fingerprint, problem, subject, expected, actual and source as properties |
| `element` | a logical location (`fullyQualifiedName` = the element id) and, when the model file is known, a physical location in it, with the line where the element is written if the implementation finds it |
| `suppressed[]` | a result with level `none` and a suppression of kind `external` with the reason as justification |
| `profiles`, `context`, `summary` | properties of the run |

## 10. IDS

Bimlint exports and imports [IDS 1.0](https://github.com/buildingSMART/IDS) for checking tools that
read it. A requirement maps to one IDS specification:

| Bimlint | IDS 1.0 |
| --- | --- |
| `for.class` | entity facet of the applicability; subtypes are written out as a list unless `exactClass` |
| `for.predefinedType` | `predefinedType` of the entity facet |
| `for.where` | property, attribute, classification, material and partOf facets of the applicability |
| `partOf` | partOf facet; `relation` → the IFC relation (`fills` → IfcRelVoidsElement and IfcRelFillsElement) |
| `unique` | not in IDS: the export lists it as not carried |
| `require` | facets of the requirements; `optional` → cardinality optional, `prohibited` → prohibited |
| `prohibited: true` | specification with applicability cardinality prohibited |
| `in`, `pattern`, `min`/`max`, `minLength`/`maxLength` | `xs:enumeration`, `xs:pattern`, bounds, length restrictions; units converted to SI |
| `title`, `source`, `message` | name, description and instructions of the specification |
| `when` | not in IDS: an export is made **for a context**, and contains the rules that apply in it |
| `severity`, overrides, exceptions, baseline | not in IDS: not exported |

Export (`bimlint ids`, [`packages/core/src/ids.ts`](../../packages/core/src/ids.ts)) is made for an IFC
schema as well as a context: subtypes are listed from that schema, rules that do not apply or are
`off` are left out, and every specification gets the rule id as its `identifier`. A part of a rule
that IDS cannot say is reported as **not carried** instead of being dropped silently: `unique`,
the IFC aliases of a property from the mapping, a `dataType` on an attribute, overrides; a rule
that cannot be written at all (an `optional` or `prohibited` condition under `where`, numeric and
text constraints on one value) is not exported and is reported too.

What an IDS checker reports for an exported rule differs from Bimlint in these points, all found by
the cross-check:

| Case | Bimlint | IDS 1.0 |
| --- | --- | --- |
| Text of only white space | empty ([5.2](#52-empty-values)): fails a required condition, absent for an optional one | a value |
| Rule for `IfcRoot` or another class above `IfcObjectDefinition` | checks the elements of the snapshot | also checks relationships, property sets and type objects |

Import is specified with its implementation.

## 11. Conformance

An implementation conforms when it produces, for every case in `spec/v0.1/conformance/` (from the
first engine release on; until then [`examples/getting-started`](../../examples/getting-started)),
the expected report (the reference engine, [`packages/core`](../../packages/core), checks every example
this way) with the same `summary` counts of elements, rules and diagnostics, the same
`suppressed`, the same compliance counts if it gives them, and the same set of diagnostics compared by `rule`, `severity`, `element.id`, `subject`, `problem` and
`fingerprint`. Messages and titles are free.

## 12. Open questions

1. Registry ids: how `@scope/name@range` is resolved and published.
2. Relations to other models: the same storey names in every discipline model.
3. Spatial context: requirements per storey or per zone.
4. Fixes: how a requirement proposes a value (`fix`) and how adapters apply it.
5. Rules as code: the plugin interface for requirements that data cannot express.
6. Property names outside IFC: whether to accept bSDD URIs as canonical names.
7. Scope of uniqueness: unique per storey or per building instead of per model; unique across
   several properties together.
8. Requirements on the model: an element must exist (a site, a building), header data (units,
   georeferencing).
9. Missing values: whether a profile can report a missing property as "not checked" instead of
   failed, as the Bundesbau working aids do ([`examples/bundesbau`](../../examples/bundesbau)).
