# Example: an IFC file

[`model.ifc`](model.ifc) is a hand-written IFC4 file in millimetres: a project, a site, a building,
a storey, a wall with a type, a door in an opening of the wall, a space in a zone with quantities,
and a proxy. [`bimlint.yaml`](bimlint.yaml) checks it against the [Bundesbau profile](../bundesbau);
[`expected.report.json`](expected.report.json) is the result.

```bash
node ../../packages/cli/dist/src/cli.js check model.ifc        # the report
node ../../packages/cli/dist/src/cli.js snapshot model.ifc     # what the engine sees
```

The door fails most rules: the file gives it none of the door properties the profile asks for.
