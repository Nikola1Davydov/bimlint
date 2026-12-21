# @bimlint/core

The reference engine of [Bimlint](https://github.com/Nikola1Davydov/bimlint#readme): it loads a project (`bimlint.yaml`, its profiles,
mapping, exceptions and baseline), checks a model snapshot and writes the report of
[spec 9](https://github.com/Nikola1Davydov/bimlint/blob/main/spec/v0.1/README.md#9-report). It knows nothing of Revit or any other authoring tool:
adapters deliver snapshots.

```ts
import { check, formatConsole } from "@bimlint/core";

const { report, warnings } = check({ config: "bimlint.yaml", snapshot: "model.snapshot.json" });
console.log(formatConsole(report));
```

`snapshot` may also be a snapshot object an adapter built in memory. A problem with the configuration
throws `ConfigError` with the list of problems.

### In a browser

The engine reads files only through `options.fs` (a `ProjectFs`). In Node it is the disk; in a
browser — or a WebView, a worker, any runtime without `node:fs` — give the project's files as a
`MemoryFs`. Bundlers pick the browser entry by the `browser` condition; `@bimlint/core/browser`
names it directly.

```ts
import { check, MemoryFs } from "@bimlint/core";

const fs = new MemoryFs({ "/project/bimlint.yaml": configText, "/project/profile/profile.yaml": profileText });
const { report } = check({ config: "/project/bimlint.yaml", snapshot, fs });
```

Paths in a `MemoryFs` are POSIX paths; relative ones lie under `/`. Fingerprints are the same in
every runtime (SHA-256 without `node:crypto`).

| Module | Spec |
| --- | --- |
| `documents.ts` — strict YAML, types from the schema, validation | 2 |
| `fs.ts`, `node-fs.ts` — where files come from: `MemoryFs`, the disk | 6 |
| `load.ts` — extends, include, prefixes, mapping, exceptions, baseline | 6, 7 |
| `units.ts`, `pattern.ts` — quantities and XSD patterns | 5 |
| `ifc.ts` — class hierarchy of IFC2X3, IFC4, IFC4X3_ADD2 (`data/ifc-classes.json`) | 4.1 |
| `evaluate.ts` — selection, severities, conditions, uniqueness, compliance, report | 4, 7.3, 8, 9 |
| `format.ts`, `html.ts` — the console view, the HTML page | 9 |
| `revit-export.ts` — a mapping from the Revit IFC export's property sets; the properties requirements read | 7.5 |

```bash
npm ci      # at the root of the repository (npm workspaces)
npm test    # builds every package, then runs the unit tests and the examples as conformance cases
```

The command line is the package [`bimlint`](https://www.npmjs.com/package/bimlint).

`data/ifc-classes.json` holds only the entity names and supertypes of the IFC schemas of
buildingSMART; `npm run ifc-classes -- IFC4=<IFC4.exp> …` regenerates it from the EXPRESS files.
