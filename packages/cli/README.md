# bimlint

The command line of [Bimlint](../../README.md).

```text
bimlint check <model.ifc | model.snapshot.json> [-c bimlint.yaml] [--phase LPH3] [--discipline ARC]
              [-f console|json] [-o report.json] [--write-baseline bimlint.baseline.json]
bimlint snapshot <model.ifc> [-o model.snapshot.json]
```

Exit codes: 0 no errors, 1 at least one error, 2 a configuration or usage error.
