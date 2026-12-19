# Template: the profile's README.md

Fill every section; write "none" rather than leaving one out. Language: the source document's
(German for a German AIA), whatever language you talk to the user in. Do not quote the document
beyond short phrases.

```markdown
# <Profile title>

Translated from: <document, edition / date>, <annexes>. Translated on <date> with Bimlint <version>.
IFC schema: <IFC4>. Phases: <hoai, or the milestones>. Disciplines: <ARC, TRW, …>.

## Summary

| | Count |
| --- | --- |
| Statements found | N |
| Translated directly | n |
| Translated with an assumption | n |
| Weaker than the source | n |
| Not expressible in Bimlint 0.1 | n |
| Out of scope (geometry, process) | n |

## Translated

| Rule | Source | Requirement | Phase / discipline | Severity |
| --- | --- | --- | --- | --- |
| `campus/wall-fire-rating` | 5.3.2, S. 31 | Tragende Wände haben eine Feuerwiderstandsklasse | ab LPH 3, ARC | error |

## Assumptions

| Rule | Assumption | Question |
| --- | --- | --- |
| `campus/door-clear-width` | Property set ePset_Tür assumed | F3 |

## Weaker than the source

| Rule | What the source asks | What the rule checks |
| --- | --- | --- |
| `campus/door-escape-width` | lichte Breite ≥ 1,00 m | Außenmaß ≥ 1,00 m |

## Not translated

| Source | Requirement | Reason |
| --- | --- | --- |
| 4.1, S. 12 | Projektbasispunkt und Nordausrichtung | model header, not expressible in 0.1 |

## Questions for the client (Rückfragen an den AG)

1. **F1** (5.3.2, S. 31): …
2. …

## Mapping notes

Parameter names of authoring tools the document mentions, and the IFC names the profile uses.

## How to check a model

    npx bimlint check model.ifc --phase LPH3 --discipline ARC

## Tests

`tests/cases.snapshot.json` has one passing and one failing element per rule;
`tests/bimlint.yaml` runs them. Result at translation: <n> rules, <n> failing elements, all `-bad`
(or `-conflict`, see the questions).

## Inventory

Every statement of the document that asks something of the model, and where it went.

| # | Source | Statement, in short | Class | Rule or section of this report |
| --- | --- | --- | --- | --- |
| 1 | 6.1.2 | Bauteile einem Geschoss zugeordnet | direct | `campus/element-on-storey` |
```
