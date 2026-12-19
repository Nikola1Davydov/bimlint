# Typical AIA statements and their translation

Examples in the wording of German AIAs and Modellierungsrichtlinien. They show the pattern, not
the values of any client.

## Translates directly

**"Alle Bauteile sind dem jeweiligen Geschoss zuzuordnen."**

```yaml
- id: element-on-storey
  title: Bauteile sind einem Geschoss zugeordnet
  for: { class: [IfcBuildingElement, IfcDistributionElement] }
  require:
    partOf: { class: IfcBuildingStorey }
```

**"Bei Wänden ist anzugeben, ob sie tragend sind."** — presence and type, not a value:

```yaml
require:
  Pset_WallCommon.LoadBearing: { dataType: IfcBoolean }
```

**"Tragende Wände erhalten ab LPH 3 eine Feuerwiderstandsklasse (F30, F60, F90)."**

```yaml
when: { phase: { from: LPH3 } }
for:
  class: IfcWall
  where: { Pset_WallCommon.LoadBearing: true }
require:
  Pset_WallCommon.FireRating: [F30, F60, F90]
```

**"Raumnummern sind eindeutig und folgen dem Schema Geschoss.Nummer (z. B. 01.023)."** — two
requirements, because they fail independently:

```yaml
- id: space-number-format
  for: { class: IfcSpace }
  require: { "@Name": { pattern: "[0-9]{2}\\.[0-9]{3}" } }
- id: space-number-unique
  for: { class: IfcSpace }
  require: { "@Name": { unique: true } }
```

**"Türen in Fluchtwegen haben eine lichte Breite von mindestens 1,00 m."** — two gaps: the selection
needs a property that says "in Fluchtwegen" (if the document names none, `FireExit` is an assumption
and a question), and IFC4 has no standard property for the clear width. A check of the overall width
is weaker than the source: say so in the title and list it under "Weaker than the source":

```yaml
title: Fluchttüren sind mindestens 1,00 m breit (Außenmaß; die lichte Breite ist nicht im Modell)
for:
  class: IfcDoor
  where: { Pset_DoorCommon.FireExit: true }        # assumed: "in Fluchtwegen" = FireExit; question
require:
  Qto_DoorBaseQuantities.Width: { min: 1.00 m }     # overall width: weaker than the clear width
```

If the client names a property for the clear width, the rule uses it instead and is no longer weaker.

**"Jedes Bauteil ist nach DIN 276 (3. Ebene) zu klassifizieren."** — "soll" would make it a warning.
A cost group of the third level has three digits and none of them is 0 (331; 330 is the second level):

```yaml
require:
  classification: { system: DIN 276, code: { pattern: "[1-8][1-9][1-9]" } }
```

Narrow it to the cost groups of the model (300 Bauwerk – Baukonstruktionen, 400 Technische Anlagen)
only if the document does. The system name must match what the models write (`DIN 276`,
`DIN 276:2018-12`, …): a question when the document does not say.

**"Proxy-Elemente sind nicht zulässig."**

```yaml
for: { class: IfcBuildingElementProxy }
prohibited: true
```

Check first that the document does not itself ask for proxies elsewhere (space reservations,
Aussparungen): the Bundesbau working aids do. Then the rule needs `where` or `predefinedType`, or the
contradiction is a question for the client.

**"Die Eigenschaft X ist, sofern vorhanden, als Zahl in mm anzugeben."**

```yaml
require:
  ePset_Client.X: { optional: true, dataType: IfcLengthMeasure }
```

**A Merkmalliste row** (`Wand | Pset_WallCommon | ThermalTransmittance | IfcThermalTransmittanceMeasure | W/m²K | LPH3 x | LPH5 x | nur Außenwände`)

```yaml
- id: wall-external-u-value-known
  title: Außenwände haben einen U-Wert
  source: { document: LOIN Anlage 2, section: "Blatt Architektur, Zeile 14" }
  when: { phase: [LPH3, LPH5] }
  for:
    class: IfcWall
    where: { Pset_WallCommon.IsExternal: true }
  require:
    Pset_WallCommon.ThermalTransmittance: { dataType: IfcThermalTransmittanceMeasure }
```

A cross in LPH 3 and LPH 5 but not in 4 is a list, not a range; a cross from LPH 3 onwards in every
later column is `{ from: LPH3 }`. In a LOIN table the information is usually required from the
milestone on and stays required: ask if the columns suggest otherwise.

## Translates with an assumption

| Statement | The gap | Write |
| --- | --- | --- |
| "Türen haben eine Türöffnungsbreite ≥ 800 mm" | no property set | the likeliest set, `description: "The property set is assumed"`, a question |
| "Räume haben eine Fläche" | net or gross, which set | `Qto_SpaceBaseQuantities.NetFloorArea`, a question |
| "Feuerwiderstand nach DIN 4102 oder EN 13501" | the form of the value | a `pattern` that accepts both forms (`(F\|REI\|EI)[0-9]{2,3}` …), listed in the report |
| "U-Wert gemäß GEG" | the threshold depends on the element and the case | presence only, the threshold as a question |
| "Bauteile sind sinnvoll zu benennen" | not measurable | presence of `@Name` at most, said so; or not translated |
| a value list given only as "z. B." | the list may not be complete | presence, or the list as a `warning`, a question |

## Not expressible in format 0.1

| Statement | Why |
| --- | --- |
| "Das Modell enthält genau ein Projekt, ein Grundstück, ein Gebäude" | requirements on the model, not on its elements |
| "Projektbasispunkt, Vermessungspunkt, Nordausrichtung, Einheiten" | the model header is not in the snapshot |
| "Geschossnamen sind in allen Fachmodellen identisch" | checks across models |
| "Fehlt die Eigenschaft, gilt die Prüfung als nicht durchgeführt" | a third result besides passed and failed (open question of the format) |
| "Die Dicke der Wand entspricht der Summe ihrer Schichten" | arithmetic between properties |
| "Jeder Raum hat mindestens eine Tür" | counting related elements |

List them in the report with their source: they are the requirements that still need another check.

## Out of scope

Geometry (Kollisionen, Doppelungen, geschlossene Raumvolumen, Wand von OK Rohdecke bis UK Rohdecke),
the process (Dateinamen, CDE, Übergabetermine, Rollen, Koordinationsrhythmus), drawings and plans
derived from the model, and requirements on documents other than the model. One line each in the
report, grouped.
