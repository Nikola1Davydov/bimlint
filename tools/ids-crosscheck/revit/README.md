# Cross-check on public Revit models

`bimlint.yaml` holds rules for IFC2X3 exports of Revit (Coordination View 2.0) that hit the data
such files carry: Revit parameters as properties, lengths at a boundary (a door exactly 0.8 m wide,
a width written as the integer 1), numeric lists with units, OmniClass numbers that are often empty,
curtain walls whose panels and mullions are parts of an aggregate, doors in openings, material layer
sets, blank references.

The models are not in this repository. `fetch.py` downloads them from a fixed commit and checks
their SHA-256:

| Model | Size | Elements | Source |
| --- | --- | --- | --- |
| `Duplex_A_20110907.ifc` | 2.4 MB | 296 | BSI (2020) "Duplex Apartment Test Files," buildingSMART International |
| `Clinic_Architectural.ifc` | 13 MB | 3 299 | BSI (2020) "Medical-Dental Test Files," buildingSMART International |

Both from <https://github.com/buildingsmart-community/Community-Sample-Test-Files> (IFC 2x3),
licensed CC BY 4.0, used unchanged. Both were exported by Autodesk Revit 2011 in metres.

```sh
.venv/bin/python -I tools/ids-crosscheck/revit/fetch.py /tmp/revit-models
.venv/bin/python -I tools/ids-crosscheck/crosscheck.py /tmp/revit-models/Clinic_Architectural.ifc \
  -c tools/ids-crosscheck/revit/bimlint.yaml --expect tools/ids-crosscheck/revit/differences.json
```

## Result (2026-12-19, ifctester 0.9.0)

All 22 rules of `bimlint.yaml` and all 21 rules of the Bundesbau example agree on both models:
the same elements checked (up to 2 400 building elements per rule) and the same ones failed, with
one documented difference:

- `wall-width-standard`: Revit writes 54 mm as `0.05400000000000001`. ifctester compares an
  `xs:enumeration` of numbers exactly and fails 451 walls of the clinic; it compares a single value
  within 1e-6, as Bimlint does everywhere (spec 5.1). A gap in ifctester, not in IDS.

The run also confirmed on real data the rule the edge cases found: the panels and mullions of
curtain walls are parts of an aggregate, and both tools find them `contained` in their storey
through it. The verdicts were checked by hand against the data for a sample of rules (boundary
widths, blank references, long names, doors that do not fill an opening in a wall).
