// The bimlint.yaml that `bimlint init` writes: a project with a context and a few requirements that
// most clients ask for, so a first check runs before any profile is chosen.

/** Editors with YAML support (VS Code: the YAML extension of Red Hat) validate and complete with it. */
export const CONFIG_SCHEMA_URL = "https://raw.githubusercontent.com/Nikola1Davydov/bimlint/main/schemas/v0.1/config.schema.json";

export const INIT_CONFIG = `# yaml-language-server: $schema=${CONFIG_SCHEMA_URL}
# The requirements a model is checked against. This is an example: change it to your client's.
# https://github.com/Nikola1Davydov/bimlint
bimlint: "0.1"

# Profiles with the client's requirements, by path (a profile folder or its profile.yaml):
# extends:
#   - ./profiles/client

# What a check assumes when it is not told otherwise: the phase (HOAI LPH1 to LPH9) and discipline of the
# model. The file holds the requirements of all phases and disciplines; exports contain them all.
context:
  phase: LPH3
  discipline: ARC

# Severities: error (default), warning, info or off, per rule id or with a wildcard.
# rules:
#   local/space-number: warning

# Your requirements. Each one says which elements it is for (class) and what they must have
# (require: Set.Property, as IFC names it). With "when" it applies only in some phases or disciplines.
# Replace or extend them with the client's.
requirements:
  - id: element-on-storey
    title: Building elements are on a storey
    for:
      class: [IfcBuildingElement, IfcDistributionElement]
    require:
      partOf: { class: IfcBuildingStorey }

  - id: wall-load-bearing
    title: Walls say whether they are load-bearing
    for:
      class: IfcWall
    require:
      Pset_WallCommon.LoadBearing: { dataType: IfcBoolean }

  - id: wall-external
    title: Walls say whether they are external
    for:
      class: IfcWall
    require:
      Pset_WallCommon.IsExternal: { dataType: IfcBoolean }

  - id: door-fire-rating
    title: Doors have a fire rating
    severity: warning
    when: { phase: { from: LPH5 }, discipline: ARC }
    for:
      class: IfcDoor
    require:
      Pset_DoorCommon.FireRating: { dataType: IfcLabel }

  - id: pump-reference
    title: Pumps have a type designation
    when: { phase: { from: LPH5 }, discipline: HLS }
    for:
      class: IfcPump
    require:
      Pset_PumpTypeCommon.Reference: { dataType: IfcIdentifier }

  - id: space-number
    title: Spaces have a unique number
    for:
      class: IfcSpace
    require:
      "@Name": { unique: true }

  - id: no-proxies
    title: No unclassified proxy elements
    severity: warning
    for:
      class: IfcBuildingElementProxy
    prohibited: true
`;

/** The same in German: `bimlint init --lang de`. */
export const INIT_CONFIG_DE = `# yaml-language-server: $schema=${CONFIG_SCHEMA_URL}
# Die Anforderungen, gegen die ein Modell geprüft wird. Ein Beispiel: an die AIA anpassen.
# https://github.com/Nikola1Davydov/bimlint
bimlint: "0.1"

# Profile mit den Anforderungen des Auftraggebers, als Pfad (Profilordner oder profile.yaml):
# extends:
#   - ./profiles/client

# Womit geprüft wird, wenn nichts anderes angegeben ist: Leistungsphase (LPH1 bis LPH9) und Disziplin des
# Modells. Die Datei enthält die Anforderungen aller Phasen und Disziplinen, Exporte enthalten sie alle.
context:
  phase: LPH3
  discipline: ARC

# Schweregrad je Regel: error (Standard), warning, info oder off.
# rules:
#   local/space-number: warning

# Die Anforderungen. Jede sagt, für welche Elemente sie gilt (class) und was diese haben müssen
# (require: Eigenschaftensatz.Eigenschaft, wie in IFC). Mit "when" gilt sie nur in bestimmten Phasen oder
# Disziplinen. Mit denen des Auftraggebers ersetzen.
requirements:
  - id: element-on-storey
    title: Bauteile sind einem Geschoss zugeordnet
    for:
      class: [IfcBuildingElement, IfcDistributionElement]
    require:
      partOf: { class: IfcBuildingStorey }

  - id: wall-load-bearing
    title: Bei Wänden ist angegeben, ob sie tragend sind
    for:
      class: IfcWall
    require:
      Pset_WallCommon.LoadBearing: { dataType: IfcBoolean }

  - id: wall-external
    title: Bei Wänden ist angegeben, ob sie Außenwände sind
    for:
      class: IfcWall
    require:
      Pset_WallCommon.IsExternal: { dataType: IfcBoolean }

  - id: door-fire-rating
    title: Türen haben eine Feuerwiderstandsklasse
    severity: warning
    when: { phase: { from: LPH5 }, discipline: ARC }
    for:
      class: IfcDoor
    require:
      Pset_DoorCommon.FireRating: { dataType: IfcLabel }

  - id: pump-reference
    title: Pumpen haben eine Typbezeichnung
    when: { phase: { from: LPH5 }, discipline: HLS }
    for:
      class: IfcPump
    require:
      Pset_PumpTypeCommon.Reference: { dataType: IfcIdentifier }

  - id: space-number
    title: Räume haben eine eindeutige Nummer
    for:
      class: IfcSpace
    require:
      "@Name": { unique: true }

  - id: no-proxies
    title: Keine nicht klassifizierten Proxy-Elemente
    severity: warning
    for:
      class: IfcBuildingElementProxy
    prohibited: true
`;
