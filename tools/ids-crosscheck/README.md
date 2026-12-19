# IDS cross-check

Checks the same IFC file twice and compares the verdicts:

1. Bimlint checks the model against a configuration (`bimlint check`).
2. The configuration is exported to IDS 1.0 (`bimlint ids`) and the IDS checker of IfcOpenShell,
   [ifctester](https://docs.ifcopenshell.org/ifctester.html), checks the model against it.

For every rule that IDS can carry, both must select the same elements and fail the same ones. The
two implementations share no code, so an agreement is evidence that the engine does what the
spec says (spec 9.4), and a disagreement is one of three things:

- a bug in Bimlint (the first run found one: a part of an aggregate counts as contained where
  the aggregate is, as in IFC; fixed in the engine and spec 4.2),
- a difference of meaning that spec 10 documents (text of only white space is empty in Bimlint),
- a gap in ifctester (0.9 compares attribute measures in the model's units, not in SI as IDS 1.0
  says, and compares a list of numbers exactly instead of within 1e-6).

Rules or parts of rules that IDS cannot say (`unique`, overrides, …) are listed as not carried.
Elements outside a snapshot (relationships, property sets, type objects), which IDS also selects
for a rule on `IfcRoot`, are named but not compared.

## Run

```sh
npm ci && npm run build                       # at the repository root
python -m venv .venv && .venv/bin/pip install -r tools/ids-crosscheck/requirements.txt
.venv/bin/python -I tools/ids-crosscheck/crosscheck.py tools/ids-crosscheck/cases/model.ifc \
  -c tools/ids-crosscheck/cases/bimlint.yaml --expect tools/ids-crosscheck/cases/cases.json
.venv/bin/python -I tools/ids-crosscheck/crosscheck.py examples/ifc/model.ifc -c examples/ifc/bimlint.yaml
```

Exit code 0 means agreement or only documented differences; 1 an unexplained difference.
`--json out.json` writes the comparison.

## Rule sets

| Folder | Model | Documented differences |
| --- | --- | --- |
| `cases/` | `cases/model.ifc`, edge cases written by `make_model.py` | `cases/cases.json` |
| `revit/` | public Revit 2011 exports (Duplex, Medical-Dental Clinic), downloaded by `revit/fetch.py` | `revit/differences.json` |
| `examples/ifc` | the IFC example of the repository with the Bundesbau profile | none |

A documented difference names a rule and an element, or only a rule when it holds for every
element of the rule.

## Cases

`cases/model.ifc` is written by `cases/make_model.py` (IfcOpenShell): an IFC4 model in millimetres
whose elements are edge cases, each named after its case — true, false, empty, blank and null
values, a value from the type replaced by the instance's, lengths in mm, an enumerated value,
`USERDEFINED` with `ObjectType`, parts of an assembly and elements in a space, nested
classification references, material layer sets and a proxy. `cases/bimlint.yaml` has one rule per
point to check; `cases/cases.json` lists the documented differences, with the reason for each.

A new rule or case that makes the tools disagree is either fixed or documented there, never
silenced without a reason.
