---
name: aia-to-profile
description: >
  Translates the information requirements of a client or project (AIA, Auftraggeber-Informationsanforderungen;
  BAP, BIM-Abwicklungsplan; EIR/BEP; LOIN annexes and attribute tables as PDF, Word or Excel) into a
  Bimlint profile: YAML requirements a model can be checked against with `bimlint check`. Use when the user
  gives such a document, or asks to turn BIM requirements, a Merkmalliste or a Prüfregelkatalog into
  Bimlint rules, a profile or a bimlint.yaml.
---

# AIA / BAP → Bimlint profile

The goal: every requirement of the document that can be checked on one IFC model becomes a Bimlint
requirement with a link to its source, and everything else is listed with the reason it was not
translated. A profile that silently drops or invents requirements is worse than none: the user will
trust its green checks.

Languages: talk to the user in their language. Write the requirement `title`s and the translation
report in the language of the source document (German for a German AIA): the report is for the people
who own that document. `id`s, `description`s and comments are in English, as the format is.

## Before you start

1. **Confidentiality.** The AIA of a real project is usually confidential. The profile stays in the
   user's project folder. Never put it, or quotes from it, into the Bimlint repository, an issue or any
   public place, and do not use `license: CC-BY-4.0` unless the issuer allows publishing. Point to the
   document in `source`; do not copy its text into the profile beyond what a title needs.
2. **Collect the inputs.** The main document and every annex it refers to (LOIN, Merkmalliste,
   Modellierungsrichtlinie, Prüfregeln). An AIA often says "siehe Anlage": if the annex is missing,
   say so and ask for it before translating the parts that depend on it.
3. **Know the format.** Read `references/format.md` (the parts of the specification a profile uses).
   If the Bimlint repository is at hand, `spec/v0.1/README.md` is the full reference, and
   `examples/bundesbau/` is a worked translation of public German requirements.
4. **Have the CLI.** `npx bimlint --version` (Node.js 22+). It validates what you write.

## Workflow

### 1. Inventory

Read the whole document and list every statement that asks something of the model, in one table,
before writing any YAML. The table goes into the report as its last section, so the counts of the
summary can be checked. A sentence that asks two things is two statements (6.2.1a, 6.2.1b). Columns:

| # | Source (section, page / sheet, row) | Requirement, in short | Elements | Information | Constraint | Phase / discipline | Must / should |

Excel attribute tables (Merkmallisten, LOIN tables) are read row by row: usually one row per
element type and property, with columns for property set, data type, unit, allowed values and a
cross per phase (LPH) or milestone. Read them with a script (e.g. Python `openpyxl`), not by eye, and
keep the sheet and row of each entry for `source`.

### 2. Classify each entry

| Class | Meaning | Goes to |
| --- | --- | --- |
| **Direct** | Class, attribute, property, classification, material or spatial membership of single elements, with a clear constraint. A term mapped by the table in `references/ifc-terms-de.md` without a choice between alternatives counts as direct ("Feuerwiderstandsklasse" → `FireRating`); list the term mappings in the report | a requirement |
| **With an assumption** | Checkable, but the document leaves a gap: property set not named, a choice between IFC alternatives (net or gross area), unit not given, values only in an example, phase unclear | a requirement, the assumption in `description`, and a question for the client |
| **Weaker than the source** | Only part of it is checkable: the overall width where the document asks the clear width, presence where it asks a threshold it does not give | a requirement whose `title` says what it checks, the gap in `description`, listed under "Weaker than the source" in the report |
| **Not expressible yet** | Model-level (the model has a site, a building), header (coordinates, units, north), across models, "nicht geprüft" as a third result | the report, with the reason |
| **Out of scope** | Geometry (collisions, duplicates, closed volumes), process (file names, CDE, deadlines, roles), drawings | the report, one line each |

`references/patterns.md` shows how typical sentences of German AIAs translate, and the known
limits of the format.

### 3. Map terms to IFC

Requirements use IFC names: classes, standard property sets, attributes. `references/ifc-terms-de.md`
maps the common German terms. Rules:

- Use the standard property (`Pset_WallCommon.FireRating`) when the document means it, even if it uses
  a German word ("Feuerwiderstandsklasse"). If the document names its own property set (`ePset_…`,
  `AG_Merkmale`), use its names exactly as written, including spaces and umlauts.
- Never invent a property set name. If the document names only the property and it is a standard
  one, use its standard set and say so in `description`. If it is the client's own property
  ("Anschlagrichtung") and no set is named, use the placeholder set `UNKNOWN_SET`
  (`UNKNOWN_SET.Anschlagrichtung`): every model fails the rule until the client answers, which is
  right, and the placeholder is easy to find and replace. Add the question.
- Never use the `Pset_` prefix for a set the document does not take from the IFC standard: it is
  reserved for buildingSMART.
- Name the IFC schema of the deliverable in `profile.ifc` (`IFC2X3`, `IFC4`, `IFC4X3_ADD2`). In IFC2X3
  some properties and classes differ; check the class exists in that schema.
- Spatial membership ("jedes Bauteil ist einem Geschoss zugeordnet") is `partOf: { class: IfcBuildingStorey }`.
- Room number and room name: `IfcSpace` `@Name` and `@LongName` in most German AIAs. Confirm against
  the document; some use `Pset_SpaceCommon.Reference`.

### 4. Map the context

- **Phases**: HOAI phases are the built-in scheme `hoai` (`LPH1` … `LPH9`). "Ab LPH 3" is
  `when: { phase: { from: LPH3 } }`. Milestones that do not fit (LPH 8.1, Meilenstein M3) are declared
  as the profile's own ordered `phaseScheme` list. A cross per LPH in an attribute table is a `when`
  with the list or range of those phases.
- **Disciplines**: use the codes of the document (ARC, TRW, TGA, HLS, ELT…) and list them in the
  report; a requirement for one discipline model gets `when: { discipline: … }`.
- **Severity**: "muss", "ist zu", "sind anzugeben", and plain statements of fact ("Türen haben …",
  "Räume erhalten …", the usual form in an AIA) → `error` (the default, leave it out); "soll",
  "sollte" → `warning`; "kann", "empfohlen" → `info`. Say in `description` when you chose a severity
  the wording does not settle.

### 5. Write the profile

```
<profile folder>/
  profile.yaml                    # id, prefix, version, title, source, ifc, phaseScheme, include
  <topic>.requirements.yaml       # one file per element group or chapter: general, walls, doors, spaces, tga…
  README.md                       # the translation report (step 7)
  tests/
    bimlint.yaml                  # extends: [../profile.yaml] and a context; used by every command of step 6
    cases.snapshot.json           # the test elements
```

A project then uses the profile with its own `bimlint.yaml` (`extends: [./path/to/profile]`); write
one only if the user asks.

- Start every file with the schema comment for editors:
  `# yaml-language-server: $schema=https://raw.githubusercontent.com/Nikola1Davydov/bimlint/main/schemas/v0.1/profile.schema.json`
  (`requirements.schema.json` for requirement files).
- `profile.id` is `@<org>/<name>`: the org is the user's office (ask, or `@local`), the name the
  document (`@acme/aia-campus-2025`). `prefix` a short lowercase word, `version` `0.1.0` for a first
  translation, `status: community` unless the issuer itself publishes it, `publisher` the office that
  translated it (leave it out if unknown); the issuer of the document goes into `source`.
- Each requirement: `id` (lowercase, hyphens, stable: other files will refer to it), `title` (the
  requirement as a person would say it), `source` with `document`, `edition`, `section`, `page` (or
  sheet and row in `section`), and `url` if public. One requirement per checkable statement: a
  sentence that asks three properties becomes three requirements, so the report says which is missing.
- Keep the source's flaws visible instead of fixing them silently: a misspelt allowed value is kept
  as written and noted in `description`; a requirement that contradicts another is translated as
  written and the contradiction goes into the report as a question. The format has no "except": once
  the client answers, the project resolves it with `overrides` in its `bimlint.yaml` (see
  `references/format.md`), or the profile's rule gets a narrower `for`.
- Question outdated references too, not only unclear ones: a withdrawn standard (DIN 4102 classes
  where EN 13501 applies), an old coordinate system (Gauß-Krüger), a superseded edition.

### 6. Prove it

Validation alone shows the YAML is well-formed, not that it means what the document means. Do both:

1. **Valid.** `npx bimlint ids -c tests/bimlint.yaml -o /dev/null`. It loads and validates
   everything; fix every error (exit code 2). The "not carried" lines on stderr only say what an IDS
   export would leave out (`unique`, for one): no action needed. Run it once per phase and discipline
   the document uses (`--phase`, `--discipline`), so no `when` is wrong in a way only one context shows.
2. **Right.** Write `tests/cases.snapshot.json`: a small hand-made model with, for each requirement,
   one element that meets it and one that violates it (ids that say which: `door-fire-rating-ok`,
   `door-fire-rating-bad`). The format is in `references/format.md`. Run
   `npx bimlint check tests/cases.snapshot.json -c tests/bimlint.yaml -o tests/report.json`
   and confirm that exactly the `-bad` elements fail, each on its own rule. A rule whose `-bad` element
   passes is wrong; fix the rule, not the test. Two expected cases besides: a `unique` rule needs two
   elements with the same value, and both fail (`-bad-1`, `-bad-2`); an element that follows one side
   of a known contradiction fails the other side (`-conflict`, with the question number in the
   report). Rules with `when` apply only in their context: run the
   check once per context with `--phase` and `--discipline`, and confirm that the report lists the
   others as not applied (`"applied": false` in `rules` of the JSON report), not as passed.
3. **Real.** If the user has an IFC export of the project, run `npx bimlint check model.ifc` and look at
   the result together: a rule that fails on nearly every element usually means a wrong property
   name or set, not a bad model. Check a few elements by hand (`npx bimlint snapshot model.ifc` shows
   what the engine sees).

### 7. The translation report

Write the profile's `README.md` from `references/translation-report.md`: what was translated, with
which assumptions, what was not and why, and the **questions for the client** (Rückfragen an den AG).
The questions are often the most useful result: ambiguities in the AIA that would otherwise surface
at delivery. Number them and give the source of each.

Then tell the user, in a few lines: how many requirements were found, translated, translated with
assumptions, not expressible, out of scope; the main questions for the client; and how to run the
check.

## Rules

- Do not invent requirements, values, property sets or thresholds the document does not give. A gap
  is a question, not a guess; an assumption you must make is written down where the rule is.
- Do not drop a requirement silently: everything in the inventory ends up in the profile or the report.
- Do not loosen a requirement to make a model pass, and do not tighten one beyond the document.
- Do not merge requirements of different sources, phases or severities into one rule.
- Every rule runs on the CLI before you report it as done.
