# Mappings: the format and the names exports write

## The document (spec 7.5, schema `mapping.schema.json`)

```yaml
bimlint: "0.1"
mapping:
  properties:
    <canonical Set.Property>:              # as the requirement names it
      revit: { guid: <shared parameter GUID>, name: <parameter>, binding: type | instance }  # shared
      # revit: { builtin: <BuiltInParameter>, binding: … }   # built-in
      # revit: { name: <parameter>, binding: … }             # project or family parameter
      # revit: [{ … }, { … }]                                # alternatives: the first that gives a value
      archicad: { name: <property> }
      ifc: [<Set.Property as exported>, …]  # tried in order when the canonical property is absent
  classes:                                  # authoring-tool category -> IFC class, for adapters
    OST_Walls: IfcWall
```

How a Revit adapter finds the parameter (spec 7.5): a shared parameter by `guid` alone (`name` only
documents it), a built-in parameter by `builtin`, the same in every Revit language, and only a project
or family parameter without a GUID by `name`. Never write `guid` and `builtin` together.

Built-in parameters the IFC common property sets are filled from (Revit API names; when unsure,
write `name` with `# confirm: builtin`, never a guessed name):

| Displayed (en / de) | `builtin` | Binding |
| --- | --- | --- |
| Mark / Kennzeichen | `ALL_MODEL_MARK` | instance |
| Type Mark / Typenkennzeichen | `ALL_MODEL_TYPE_MARK` | type |
| Comments / Kommentare | `ALL_MODEL_INSTANCE_COMMENTS` | instance |
| Fire Rating (walls, floors) | `FIRE_RATING` | type |
| Fire Rating (doors) | `DOOR_FIRE_RATING` | type |
| Function (walls) / Funktion | `FUNCTION_PARAM` | type |
| Number, Name (rooms) / Nummer, Name | `ROOM_NUMBER`, `ROOM_NAME` | instance |
| Area, Perimeter, Volume (rooms) | `ROOM_AREA`, `ROOM_PERIMETER`, `ROOM_VOLUME` | instance |

Every entry needs at least one of `revit`, `archicad`, `ifc`. Only `ifc` changes what the check
reads today. A configuration takes one or more mappings: `mapping: ./office.mapping.yaml` or a list.

How the engine uses `ifc` names:

- Only for properties (`Set.Property`); not for attributes, classifications, materials.
- Only when the element has no canonical property at all. A canonical property that is present but
  empty (or a placeholder such as `"Fire Rating"`) is used as it is and fails as `empty` or `value`.
- The value is used as it is: no unit or type conversion, no value translation.
- Diagnostics still name the canonical property, so the report reads the same with or without the
  mapping.

## Names in IFC exports

| Tool / export | Property set names | Notes |
| --- | --- | --- |
| Revit, "Export Revit property sets" | `PSet_Revit_<parameter group>` (instance), `PSet_Revit_Type_<parameter group>` (type) | Group names in the language of Revit (`Identity Data`, `Dimensions`, `Other`; German `Identitätsdaten`, `Abmessungen`, `Sonstige`); the property is the parameter name |
| Revit, "Export IFC common property sets" | `Pset_WallCommon` … | Filled from built-in parameters (Fire Rating → FireRating, Function → IsExternal, Structural → LoadBearing) or from parameters named like the IFC property |
| Revit, user-defined property sets | as the definition file says | The file lists set, applicable classes, property, type and the Revit parameter |
| Revit, base quantities | `Qto_*BaseQuantities` (IFC4), `BaseQuantities` (IFC2X3) | Computed from geometry |
| ArchiCAD | `ArchiCADProperties`, `AC_Pset_*`, or the sets of the translator's property mapping | Depends on the IFC translator |
| Templates from COBie or GSA | `COBie_*`, `GSA *` | Often placeholders equal to the parameter name |

These names vary with the version, language and settings of the export: take the names from the
snapshot, never from this table.

## Revit shared parameter file

A tab-separated text file. The parameters are the `PARAM` lines:

```
*PARAM	GUID	NAME	DATATYPE	DATACATEGORY	GROUP	VISIBLE	DESCRIPTION	USERMODIFIABLE	HIDEINVIEW
PARAM	3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90	FW_Klasse	TEXT		1	1		1	0
```

`DATATYPE` tells whether the values can fit a requirement: `YESNO` for booleans, `TEXT` for labels,
`LENGTH`, `AREA`, `VOLUME`, `NUMBER`, `INTEGER` for quantities. A `TEXT` parameter mapped to a boolean
requirement will fail as `data-type`.
