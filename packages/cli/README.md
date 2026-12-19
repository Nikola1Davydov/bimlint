# bimlint

The command line of [Bimlint](../../README.md).

```text
bimlint check <model.ifc | model.snapshot.json> [-c bimlint.yaml] [--phase LPH3] [--discipline ARC]
              [-f console|json] [-o report.json] [--write-baseline bimlint.baseline.json]
bimlint snapshot <model.ifc> [-o model.snapshot.json]
bimlint ids [-c bimlint.yaml] [--phase LPH3] [--discipline ARC] [--schema IFC4] [-o requirements.ids]
```

Exit codes: 0 no errors, 1 at least one error, 2 a configuration or usage error.

`ids` writes the rules that apply in the context as IDS 1.0 for one IFC schema (spec 10). What IDS
cannot carry (`unique`, overrides, …) is listed on stderr as "not carried", never dropped silently.
