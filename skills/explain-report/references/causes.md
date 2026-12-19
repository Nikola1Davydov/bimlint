# Causes by problem kind

`problem` in a diagnostic is one of the kinds below. For each: what it means, the usual causes, and
how to tell them apart.

## missing — the element has no such property or attribute

| Signal | Likely cause | Check |
| --- | --- | --- |
| All or nearly all checked elements | The property set is not exported (common property sets off, user-defined set not configured), or the rule names a set the export does not use | Snapshot: is the property there under another set or name? Does any element have it? |
| The property exists under another set (`ArchiCADProperties.FireRating`, `Pset_WallCommon` vs `AG_Wand`) | Export mapping differs from the profile | Fix the export mapping, or add `ifc:` names in a Bimlint mapping (spec 7.5) |
| Only elements of some types or families | Those types do not have the parameter, or it is bound to other categories | Group failing elements by name / type |
| Only `Qto_*` properties | Base quantities not exported; or an IFC2X3 export, where exporters usually write the set as `BaseQuantities` | Exporter option "base quantities"; with IFC2X3, look for `BaseQuantities.*` in the snapshot: export IFC4 as the profile says, or map the names |
| A whole classification system or property set family missing, other systems present (OmniClass, Uniformat, `PSet_Revit_*`) | The model was made for another country, standard or client | Say it first; the fix is assigning the data (by type), not an export setting |
| Only some storeys or one discipline model | Different export settings or templates per model | Compare the export settings and the IFC headers of the models |

## empty — present, but no value or only spaces

The parameter exists and is exported, but nobody filled it. Type parameters: one empty type makes
every instance fail, so group by type name. Instance parameters: list per storey or room.

## value — present, but does not meet the constraint

Look at the distinct `actual` values against `expected`:

| `actual` | Likely cause |
| --- | --- |
| the parameter's own name (`"Fire Rating"`, `"OperationType"`) | A template placeholder (COBie, GSA): the parameter was never filled. Treat as empty |
| `"F 90"`, `"f90"`, `"F90 "` against `F90` | Spelling convention; the comparison is exact (case and spaces count). A text replace in the type parameters |
| `"ja"`/`"nein"`, `"1"`/`"0"` against a boolean | The parameter is text, not Yes/No (also shows as `data-type`) |
| a number 1000× or 1000000× off | Unit: a length entered in mm in a number parameter, or a quantity exported in the wrong unit |
| many different values | Manual input without a value list; propose a value list (key schedule, Property Manager options) |
| values from another document (`REI 90` vs `F90`) | The office uses another standard than the AIA: ask which applies, possibly a profile question |

## data-type — the value has the wrong type

A text where a boolean or a number is required: the parameter was created with the wrong type in
the authoring tool, or exported through a property set definition with the wrong type. Changing a
parameter's type usually means a new parameter and moving the values.

## not-part-of — not in the required spatial or aggregation structure

| Signal | Likely cause |
| --- | --- |
| Many elements not on a storey | Levels not exported as storeys (Revit: "Building Story" off on that level); elements on a reference level |
| Parts of stairs, curtain walls, assemblies | Parts belong to an aggregate; the engine follows the aggregate to its container (spec 4.2). If they still fail, the aggregate itself is not contained |
| Spaces not in a zone | Zones not exported or rooms not assigned |
| Doors or windows not in a wall (`relation: fills`) | Placed free-standing or in a curtain wall / opening that is not exported as a void |

## duplicate — the value is not unique

List the groups of elements that share a value (`actual`), not just the count. Usual causes: copied
rooms or storeys keeping their number, a number reused on another storey, several discipline models
merged.

## prohibited-element — an element that must not exist

Mostly `IfcBuildingElementProxy`: families or objects without an IFC class. Group by element name
(family/type): each group is one class assignment in the tool or the export mapping.

## prohibited-property — a property that must not be present

Usually a property set that the export writes by default (tool-specific sets) and the client does
not want. An export setting.

## Is the rule wrong?

Suspect the rule, not the model, when:

- every element fails the same way and the information is in the model under another name;
- the `expected` value does not match the AIA (`source` in the diagnostic points to the section);
- two rules contradict each other (one requires what another prohibits);
- the threshold or value list is not in the source document;
- the allowed values cannot fit every element (F30/F60/F90 on every door, also doors without fire
  requirements) or are misspelt: read `expected`, even when the problem is `missing`;
- the profile's IFC schema differs from the model's.

Say it, name the rule and its `source`, and leave the decision to whoever maintains the profile.
