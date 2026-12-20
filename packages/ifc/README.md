# @bimlint/ifc

Reads IFC files (IFC2X3, IFC4, IFC4X3_ADD2) into a Bimlint [snapshot](https://github.com/Nikola1Davydov/bimlint/blob/main/spec/v0.1/README.md#3-model-snapshot),
with [web-ifc](https://github.com/ThatOpen/engine_web-ifc) (MPL-2.0).

```ts
import { readIfcFile } from "@bimlint/ifc";
import { evaluate, loadProject } from "@bimlint/core";

const snapshot = await readIfcFile("model.ifc");
const { report } = evaluate(loadProject("bimlint.yaml"), snapshot);
```

In a browser, read the bytes of the file with `readIfc`; serve `web-ifc.wasm` (from the `web-ifc`
package) and say where it lies before the first call. Without cross-origin isolation (GitHub Pages,
most hosts) use the single-threaded build:

```ts
import { configureWebIfc, readIfc } from "@bimlint/ifc"; // the bundler picks the browser entry

configureWebIfc({ wasmPath: "/assets/", singleThread: true });
const snapshot = await readIfc(new Uint8Array(await file.arrayBuffer()), { fileName: file.name });
```

| Snapshot | From the IFC file |
| --- | --- |
| elements | every `IfcObject` (products, spatial elements, zones and other groups) and the `IfcProject` |
| `id`, `class`, `predefinedType` | `GlobalId`, the entity, `PredefinedType` |
| `attributes` | the direct attributes with simple values; measures as `{ value, dataType, unit }` in SI |
| `properties` | `IfcPropertySingleValue`, `IfcPropertyEnumeratedValue` and quantities of the type (`origin: type`), replaced by the element's own (`origin: instance`); `{ value, dataType }` |
| `classifications` | `IfcClassificationReference`: `Identification` (IFC4) or `ItemReference` (IFC2X3) as the code, the name of the `IfcClassification` at the top as the system |
| `materials` | names of `IfcMaterial`, layer, profile and constituent sets, lists — of the element and its type |
| `partOf` | contained, aggregated, nested, group, fills (fills and voids) |
| units | lengths, areas, volumes, masses, angles and times from `IfcProject.UnitsInContext` (SI prefixes and conversion-based units such as degrees) to SI |

Not read yet: bounded, list, table and reference properties; complex properties; geometry.
