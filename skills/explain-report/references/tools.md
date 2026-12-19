# Where to fix it: Revit, ArchiCAD and their IFC export

Menu and option names as of recent versions (Revit 2024–2026 with the Autodesk IFC exporter,
ArchiCAD 26–28). They change between versions: say so when you give a path, and prefer naming the
concept (export setup, property mapping) over a click path you are not sure of.

## Revit

| Problem | Where |
| --- | --- |
| Standard property sets (`Pset_WallCommon` …) missing | IFC export setup → Property Sets: "Export IFC common property sets" |
| A user-defined property set (`ePset_…`, client sets) | Export setup → Property Sets: "Export user defined property sets" with a definition file (text file: property set, applicable classes, property name, data type, Revit parameter) |
| Revit parameter exported under the wrong name | The user-defined property set file, or the parameter mapping table of the export setup |
| `Qto_*BaseQuantities` missing | Export setup → "Export base quantities" |
| Elements exported as `IfcBuildingElementProxy` | Category mapping (IFC options / export classes table), or per family the parameters `IfcExportAs` (class) and `IfcExportType` (predefined type) |
| Wrong predefined type | `IfcExportType` on the type or instance |
| Not on a storey | Level properties: "Building Story" (only such levels become `IfcBuildingStorey`; elements on other levels go to the storey below) |
| Room number / name | Room parameters Number → `IfcSpace.Name`, Name → `IfcSpace.LongName` by default |
| Spaces in no `IfcZone` | The exporter builds zones from room parameters (`ZoneName`, with `ZoneDescription`, `ZoneObjectType`, … in recent versions); fill `ZoneName` per room |
| Classification (DIN 276 …) missing | A classification code parameter on types (`ClassificationCode` by default), and the classification settings of the export setup (name and edition of the system, written as `IfcClassificationReference`) |
| Storey names | The level names in Revit; the storey takes the level's name |
| `Qto_*` sets named `BaseQuantities` | IFC2X3 exports; export IFC4 when the profile is for IFC4 |
| `Pset_WallCommon.IsExternal` | Wall type Function (Exterior / Interior) |
| `Pset_*Common.LoadBearing` | The structural flag of walls, columns, floors ("Structural" / structural usage) |
| `Pset_*Common.FireRating` | Built-in type parameter "Fire Rating" on walls, doors, floors, … |
| Many empty or inconsistent values | Type parameters (edit once per type), key schedules or a value list; schedules to fill and review in bulk |
| Text instead of Yes/No | The shared parameter's type; a new Yes/No parameter, values moved with a schedule |

## ArchiCAD

| Problem | Where |
| --- | --- |
| Properties exported under wrong sets or names | IFC Translators (File → Interoperability → IFC) → the export translator → Property Mapping for IFC export |
| Elements as `IfcBuildingElementProxy` or the wrong class | Element classification: the classification of the element mapped to an IFC type ("Type Mapping for IFC export"), or the IFC type set on the element |
| `Qto_*` missing | The translator's data conversion / quantity settings |
| Custom properties empty or missing | Property Manager: availability of the property for the classification of the element; Expressions to fill values |
| Zones (spaces): number and name | Zone Number → `IfcSpace.Name`, Zone Name → `IfcSpace.LongName` by default |
| Not on a storey | Elements are always on a home story; check that the story is exported and not filtered out by the translator's model filter |
| Inconsistent values | Properties with a predefined option set instead of free text |

## Any tool: check before re-exporting

- Re-export with the corrected settings, then `npx bimlint check` again and compare the summary.
- `npx bimlint snapshot model.ifc -o model.snapshot.json` shows what Bimlint sees of an element: look
  up a failing element's id to confirm the property is (or is not) there before changing the model.
- If the information is there under another name and the office cannot change the export, a Bimlint
  mapping (`ifc:` alternative names, spec 7.5) lets the check read it; the requirement keeps its name.
