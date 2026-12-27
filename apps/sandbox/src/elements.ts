// German names of IFC classes, and common properties of IFC's own sets to choose from.

export const ELEMENTS: Record<string, string> = {
  IfcWall: "Wände",
  IfcDoor: "Türen",
  IfcWindow: "Fenster",
  IfcSlab: "Decken und Platten",
  IfcColumn: "Stützen",
  IfcBeam: "Balken und Träger",
  IfcRoof: "Dächer",
  IfcStair: "Treppen",
  IfcSpace: "Räume",
};

const OTHERS: Record<string, string> = {
  IfcRoot: "Alle Objekte",
  IfcBuildingElement: "Bauteile",
  IfcBuiltElement: "Bauteile",
  IfcDistributionElement: "Technische Anlagen",
  IfcBuildingStorey: "Geschosse",
  IfcBuilding: "Gebäude",
  IfcZone: "Raumgruppen",
  IfcBuildingElementProxy: "Platzhalter (Proxy)",
};

export const elementName = (cls: string) => ELEMENTS[cls] ?? OTHERS[cls] ?? cls;

export const TYPES: [string, string][] = [
  ["IfcLabel", "Text"],
  ["IfcBoolean", "Ja/Nein"],
  ["IfcInteger", "Ganzzahl"],
  ["IfcReal", "Zahl"],
  ["IfcLengthMeasure", "Länge"],
  ["IfcAreaMeasure", "Fläche"],
  ["IfcVolumeMeasure", "Volumen"],
];

/** [property, meaning, data type] */
type Known = [string, string, string];
const FIRE: Known = ["FireRating", "Feuerwiderstandsklasse", "IfcLabel"];
const SOUND: Known = ["AcousticRating", "Schallschutz", "IfcLabel"];
const BEARING: Known = ["LoadBearing", "tragend", "IfcBoolean"];
const EXTERNAL: Known = ["IsExternal", "Außenbauteil", "IfcBoolean"];
const SECURITY: Known = ["SecurityRating", "Einbruchhemmung", "IfcLabel"];
const ACCESSIBLE: Known = ["HandicapAccessible", "barrierefrei", "IfcBoolean"];
const REFERENCE: Known = ["Reference", "Typbezeichnung", "IfcIdentifier"];

const KNOWN: Record<string, [string, Known[]]> = {
  IfcWall: ["Pset_WallCommon", [FIRE, SOUND, BEARING, EXTERNAL, REFERENCE]],
  IfcDoor: ["Pset_DoorCommon", [FIRE, SOUND, SECURITY, EXTERNAL, ACCESSIBLE, ["FireExit", "Notausgang", "IfcBoolean"], ["SelfClosing", "selbstschließend", "IfcBoolean"], REFERENCE]],
  IfcWindow: ["Pset_WindowCommon", [FIRE, SOUND, SECURITY, EXTERNAL, REFERENCE]],
  IfcSlab: ["Pset_SlabCommon", [FIRE, SOUND, BEARING, EXTERNAL, REFERENCE]],
  IfcColumn: ["Pset_ColumnCommon", [FIRE, BEARING, EXTERNAL, REFERENCE]],
  IfcBeam: ["Pset_BeamCommon", [FIRE, BEARING, EXTERNAL, REFERENCE]],
  IfcRoof: ["Pset_RoofCommon", [FIRE, EXTERNAL, REFERENCE]],
  IfcStair: ["Pset_StairCommon", [FIRE, ACCESSIBLE, ["FireExit", "Fluchtweg", "IfcBoolean"], REFERENCE]],
  IfcSpace: ["Pset_SpaceCommon", [["PubliclyAccessible", "öffentlich zugänglich", "IfcBoolean"], ACCESSIBLE, REFERENCE]],
};

export interface KnownProperty {
  property: string;
  meaning: string;
  dataType: string;
}

export function knownProperties(cls: string): KnownProperty[] {
  const [set, list] = KNOWN[cls] ?? ["", []];
  return list.map(([name, meaning, dataType]) => ({ property: `${set}.${name}`, meaning, dataType }));
}
