# Getting started

A small client profile, a project configuration, a model and the report the engine must produce.
It is also the first conformance case of the specification.

| File | What it is |
| --- | --- |
| [`profile/`](profile) | The client's requirements: six of them, prefix `demo` |
| [`bimlint.yaml`](bimlint.yaml) | The project: extends the profile, phase LPH3, one severity changed, one override |
| [`revit.mapping.yaml`](revit.mapping.yaml) | How the office names those properties in Revit and in its IFC export |
| [`bimlint.exceptions.yaml`](bimlint.exceptions.yaml) | One proxy element the client accepted |
| [`model.snapshot.json`](model.snapshot.json) | Eleven elements, as an adapter would deliver them |
| [`expected.report.json`](expected.report.json) | The result |

## Compliance, as a report for the client would say it

| Requirement | Checked | Comply |
| --- | --- | --- |
| Load-bearing walls have a fire rating | 3 | 1 (33 %) |
| External walls meet the thermal transmittance limit | 3 | 1 (33 %) |
| Doors are at least 900 mm wide | 2 | 1 (50 %) |
| Spaces are numbered storey.number | 2 | 1 (50 %) |
| No proxy elements | 2 | 0, 1 accepted by exception |
| Walls are classified by cost group (DIN 276) | from LPH5 | — |

4 of 10 checked elements meet every requirement. Checked against `@examples/getting-started` 0.1.0, phase LPH3.

## What the result shows

| Element | Rule | Result | Why |
| --- | --- | --- | --- |
| AW 36.5 Mauerwerk (`IfcWallStandardCase`) | fire rating, U-value | ok | A subtype of `IfcWall`, so both rules select it |
| IW 24 Beton | `demo/wall-fire-rating` | error `empty` | FireRating is there but empty |
| AW 30 Beton | `demo/wall-fire-rating` | error `value` | `F 90` has a space; the pattern wants `F90` |
| AW 30 Beton | `demo/wall-external-u-value` | warning `value` | 0.35 > 0.28 W/(m²·K); the project lowered the severity to warning |
| AW 17.5 Vorsatzschale | `demo/wall-external-u-value` | warning `missing` | External, no U-value; not load-bearing, so no fire rating needed |
| Temp Bauzaun | `demo/wall-fire-rating` | — | Switched off for walls named `Temp…` by an override |
| T 88.5 | `demo/door-clear-width` | error `value` | 885 mm < 900 mm; the model stores 0.885 m |
| T 101 | — | ok | |
| Space 01.012 | — | ok | |
| Space Büro | `demo/space-number` | error `value` | Name is not `01.012`-like; the requirement's own message is used |
| Generic Model 1 | `demo/no-proxies` | error `prohibited-element` | |
| Hersteller Aufzug | `demo/no-proxies` | suppressed | Exception with the client's agreement |
| all walls | `demo/wall-cost-group` | skipped | Applies from LPH5; the project is in LPH3 |
