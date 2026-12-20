// The bimlint.yaml that `bimlint init` writes: a project with a context and a few requirements that
// most clients ask for, so a first check runs before any profile is chosen.

/** Editors with YAML support (VS Code: the YAML extension of Red Hat) validate and complete with it. */
export const CONFIG_SCHEMA_URL = "https://raw.githubusercontent.com/Nikola1Davydov/bimlint/main/schemas/v0.1/config.schema.json";

export const INIT_CONFIG = `# yaml-language-server: $schema=${CONFIG_SCHEMA_URL}
# Bimlint configuration: https://github.com/Nikola1Davydov/bimlint
bimlint: "0.1"

# Profiles with the client's requirements, by path (a profile folder or its profile.yaml):
# extends:
#   - ./profiles/client

# The project phase (HOAI LPH1 to LPH9) and the discipline of this model.
context:
  phase: LPH3
  discipline: ARC

# Severities: error (default), warning, info or off, per rule id or with a wildcard.
# rules:
#   local/space-number: warning

# Project requirements (rule ids local/<id>). Replace or extend them with the client's.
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
    for:
      class: IfcDoor
    require:
      Pset_DoorCommon.FireRating: null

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
