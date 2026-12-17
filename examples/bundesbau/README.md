# Example: the public Bundesbau working aids as a profile

A test of the format on real requirements: the model requirements that the public working aids of
[BIM für Bundesbauten](https://fib-bund.de/Inhalt/Themen/BIM_fuer_Bundesbauten/) state or give as
examples, translated into [`profile/`](profile). Unofficial: not endorsed by BMWSB, BMVg or BImA.

| Source | Edition | Used for |
| --- | --- | --- |
| Arbeitshilfe Muster-AIA | August 2022 | Structure, phases, what an AIA must define |
| Arbeitshilfe Modellierungsvorgaben | Oktober 2023 | GUID, classification, walls, columns, storeys, spaces, proxies |
| Arbeitshilfe Modellprüfung | Juni 2023 | Example check rules for doors (Abbildung 9), attribute check example (2.3) |
| Arbeitshilfe LOIN-Konzept | — | Milestones and the structure of property requirements |

## What the Muster-AIA is

The Muster-AIA is a template of the process: roles, CDE, coordination, deliverables. Its tables for
classification, units, coordinates and naming are empty, to be filled per project, and it leaves
element requirements to a **LOIN annex** ("Die AIA gelten gemeinsam mit dem LOIN-Anhang"). The
example annex the LOIN working aid refers to is an Excel file that is not published. So the
requirements here come from the examples and rules in the other working aids.

That is the gap Bimlint is for. The Modellprüfung working aid says (section 2.3): *"Da bisher keine
neutrale Prüfregelsprache existiert, ist ein Austausch der Prüfregeln unter den verschiedenen
Modellcheckern nicht möglich."*

## Translated: 21 requirements

| File | Requirements |
| --- | --- |
| [`general`](profile/general.requirements.yaml) | GUID form and uniqueness, elements on a storey, DIN 276 cost group, load-bearing and external known for walls, load-bearing known for columns, storey names without spaces, proxies named |
| [`spaces`](profile/spaces.requirements.yaml) | Room number and its uniqueness, zone, area, perimeter and volume |
| [`doors`](profile/doors.requirements.yaml) | The seven rules of Abbildung 9 (IsExternal, Reference, FireRating, AcousticRating, Anschlag, Anzahl Flügel, Öffnungsart), with LPH 2 where the text says so, and the 800 mm width example |

Everything that is a property, attribute or classification of one element translated without
changes to the format. Findings on the way:

- **Proxies are allowed.** The working aid wants space reservations as `IfcBuildingElementProxy`, so
  "no proxies", a common office rule, would contradict it; the profile requires a name instead.
- **The source examples have flaws a linter makes visible.** Abbildung 9 requires F30, F60 or F90
  on *every* door, also doors without fire requirements; "mehrflüglig" is spelled differently from
  "einflügelig". The profile keeps them as written and says so.
- **Property names with spaces and umlauts** (`ePset_EigenschaftssatzTüren.Anzahl Flügel`) work.
- **The LOIN milestones** (LPH 1–2, 3–4, 5–7, 8.1, 8.2) do not fit the built-in `hoai` scheme
  (LPH 8.1 and 8.2); a profile can declare them as its own `phaseScheme`.

## Not expressible yet

| Requirement | Source | What the format lacks |
| --- | --- | --- |
| The model has project, site, building, storeys | Muster-AIA 8.1, Modellprüfung 4.2 | Requirements on the model (an element must exist) |
| Coordinates, project base point, north, units | Muster-AIA 8.3, 8.4 | Requirements on the model header |
| A missing property is "nicht geprüft", not failed | Modellprüfung 2.3 | A third result besides passed and failed |
| Storey names are the same in every discipline model | Modellierungsvorgaben 2.5.2 | Checks across models |

## Out of scope: geometry and process

Duplicates and collisions, closed room volumes, walls from top of slab to underside of slab, file
naming, plans derived from the model. These are for model checkers with geometry, or for the CDE.

## The example model

[`model.snapshot.json`](model.snapshot.json) is a small office wing with deliberate problems: a wall
on no storey with a malformed GUID, a column without its load-bearing flag, a storey name with a
space, two spaces with the same number (one outside any zone), and a door with a wrong fire rating,
no handing and a clear width of 760 mm. [`expected.report.json`](expected.report.json) is the result:
7 of 13 checked elements meet every requirement.

```bash
node ../../packages/core/dist/src/cli.js check model.snapshot.json
```
