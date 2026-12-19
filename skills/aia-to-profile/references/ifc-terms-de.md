# German BIM terms → IFC

The usual IFC names for terms in German AIAs, Modellierungsrichtlinien and Merkmallisten. Property
names are those of the IFC4 standard property sets; IFC2X3 has most of them, with exceptions noted.
When the document gives its own names, use those. When unsure whether a property exists in the
schema of the deliverable, check the buildingSMART documentation of that IFC version
(standards.buildingsmart.org) and say in `description` which you used.

## Spatial structure

| German | IFC |
| --- | --- |
| Projekt | `IfcProject` |
| Grundstück, Liegenschaft | `IfcSite` |
| Gebäude, Bauwerk | `IfcBuilding` |
| Geschoss, Ebene | `IfcBuildingStorey`; name in `@Name`, Höhe (OKFF/OKRD) in `@Elevation` |
| Raum | `IfcSpace`; Raumnummer usually `@Name`, Raumname `@LongName` |
| Zone, Nutzungseinheit, Brandabschnitt | `IfcZone` (`partOf: { class: IfcZone, relation: group }`); Brandabschnitt sometimes `IfcSpatialZone` (IFC4) |
| einem Geschoss zugeordnet | `partOf: { class: IfcBuildingStorey }` |

## Building elements (Bauteile)

| German | IFC class | Common property set |
| --- | --- | --- |
| Wand, Außenwand, Innenwand | `IfcWall` (IFC2X3 also `IfcWallStandardCase`, included as a subtype) | `Pset_WallCommon` |
| Decke, Bodenplatte, Geschossdecke | `IfcSlab` (`predefinedType: FLOOR`, `BASESLAB`) | `Pset_SlabCommon` |
| Dach | `IfcRoof`, roof slabs `IfcSlab` `ROOF` | `Pset_RoofCommon` |
| Stütze | `IfcColumn` | `Pset_ColumnCommon` |
| Träger, Unterzug | `IfcBeam` | `Pset_BeamCommon` |
| Tür | `IfcDoor` | `Pset_DoorCommon` |
| Fenster | `IfcWindow` | `Pset_WindowCommon` |
| Treppe, Treppenlauf | `IfcStair`, `IfcStairFlight` | `Pset_StairCommon`, `Pset_StairFlightCommon` |
| Rampe | `IfcRamp` | `Pset_RampCommon` |
| Geländer, Brüstung (als Geländer) | `IfcRailing` | `Pset_RailingCommon` |
| Bekleidung, Bodenbelag, abgehängte Decke | `IfcCovering` (`FLOORING`, `CEILING`, `CLADDING`) | `Pset_CoveringCommon` |
| Vorhangfassade | `IfcCurtainWall` | `Pset_CurtainWallCommon` |
| Fundament, Streifenfundament | `IfcFooting` | `Pset_FootingCommon` |
| Pfahl | `IfcPile` | `Pset_PileCommon` |
| Bauteil allgemein, alle Bauteile | `IfcBuildingElement` (IFC2X3, IFC4); `IfcBuiltElement` in IFC4X3 |
| Platzhalter, Proxy, sonstiges Bauteil | `IfcBuildingElementProxy` |
| Aussparung, Durchbruch (geplant) | `IfcBuildingElementProxy` with `predefinedType: PROVISIONFORVOID` (IFC4), or as the document says |
| Öffnung (im Bauteil) | `IfcOpeningElement` |
| Möblierung | `IfcFurnishingElement` (IFC4: `IfcFurniture`) |
| TGA-Bauteil allgemein | `IfcDistributionElement` |
| Leitung, Rohr, Kanal | `IfcFlowSegment` (IFC4: `IfcPipeSegment`, `IfcDuctSegment`, `IfcCableSegment`…) |
| Armatur, Formteil | `IfcFlowFitting`, `IfcFlowController` (IFC4: `IfcPipeFitting`, `IfcValve`…) |
| Gerät, Anlage | `IfcFlowTerminal`, `IfcEnergyConversionDevice` (IFC4: `IfcAirTerminal`, `IfcBoiler`…) |

## Properties

| German | Usual IFC property |
| --- | --- |
| tragend | `Pset_<X>Common.LoadBearing` (IfcBoolean) |
| Außenbauteil, außenliegend | `Pset_<X>Common.IsExternal` (IfcBoolean) |
| Feuerwiderstandsklasse, Brandschutzklasse (F30, REI 90, T30) | `Pset_<X>Common.FireRating` (IfcLabel) |
| Schallschutz, Schalldämmmaß | `Pset_<X>Common.AcousticRating` (IfcLabel) |
| Wärmedurchgangskoeffizient, U-Wert | `Pset_<X>Common.ThermalTransmittance` (W/(m2·K)) |
| brennbar | `Pset_<X>Common.Combustible` (IfcBoolean) |
| Baustoffklasse, Brandverhalten (A1, B1) | `Pset_<X>Common.SurfaceSpreadOfFlame` (IfcLabel) |
| Typbezeichnung, Typ, Kennzeichen | `Pset_<X>Common.Reference` (IfcIdentifier) |
| Status (neu, Bestand, Abbruch) | `Pset_<X>Common.Status` (IfcLabel: NEW, EXISTING, DEMOLISH, TEMPORARY) |
| barrierefrei | `Pset_DoorCommon.HandicapAccessible`, `Pset_SpaceCommon.HandicapAccessible` |
| Fluchttür, Notausgang | `Pset_DoorCommon.FireExit` |
| selbstschließend, Rauchschutz | `Pset_DoorCommon.SelfClosing`, `Pset_DoorCommon.SmokeStop` |
| Bezeichnung, Name | `@Name` |
| Beschreibung | `@Description` |
| Kostengruppe (DIN 276) | `classification: { system: DIN 276, code: … }`; the system name as written in the models (ask) |
| Material | `material` |
| Raumfläche, Netto-Raumfläche (NRF) | `Qto_SpaceBaseQuantities.NetFloorArea` (m2) |
| Brutto-Grundfläche des Raums | `Qto_SpaceBaseQuantities.GrossFloorArea` |
| lichte Raumhöhe | `Qto_SpaceBaseQuantities.FinishCeilingHeight` or `Height`; ask which |
| Raumvolumen | `Qto_SpaceBaseQuantities.NetVolume` / `GrossVolume` |
| Umfang | `Qto_SpaceBaseQuantities.NetPerimeter` / `GrossPerimeter` |
| Wanddicke | `Qto_WallBaseQuantities.Width` (m) |
| Wandlänge, -höhe | `Qto_WallBaseQuantities.Length`, `Height` |
| Tür-, Fensterbreite und -höhe | `Qto_DoorBaseQuantities.Width`, `Height` (IFC4); attributes `@OverallWidth`, `@OverallHeight` (both schemas) |
| Raumnutzung, Nutzungsart (DIN 277) | a classification (`system: DIN 277`) or a property the document names; ask |
| GUID | `"@GlobalId"` (22 characters `[0-9A-Za-z_$]`) |

Notes:

- Quantity sets (`Qto_…`) are only present if the export writes base quantities. Requiring an area
  that the authoring tool does not export makes every space fail; ask whether base quantities are
  part of the export settings, and say so in the report.
- IFC2X3 has no `Qto_*BaseQuantities` as standard sets; exporters write `BaseQuantities`. For an
  IFC2X3 deliverable ask which name the exports use.
- Revit and ArchiCAD parameter names (`Brandschutz`, `Raumnummer`) are not requirement names. If the
  document gives them, the requirement uses the IFC name and the office writes a mapping
  (`revit.mapping.yaml`); list the pairs in the report.
