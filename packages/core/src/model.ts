// Types of the Bimlint documents (spec/v0.1). They follow the JSON Schemas in schemas/v0.1;
// documents are validated against those before they reach these types.

export type Severity = "error" | "warning" | "info";
export type SeveritySetting = Severity | "off";
export type Scalar = string | number | boolean;
export type Relation = "contained" | "aggregated" | "group" | "nested" | "fills";

export interface ValueConstraintObject {
  equals?: Scalar;
  in?: Scalar[];
  pattern?: string;
  min?: number | string;
  max?: number | string;
  minExclusive?: number | string;
  maxExclusive?: number | string;
  minLength?: number;
  maxLength?: number;
  dataType?: string;
  optional?: boolean;
  prohibited?: boolean;
  unique?: true;
}

/** A scalar means equals, a list means in, null or {} means present and not empty. */
export type ValueConstraint = Scalar | null | Scalar[] | ValueConstraintObject;

export interface ClassificationConstraint {
  system: string;
  code?: ValueConstraint;
}

export interface PartOfConstraint {
  class: string;
  predefinedType?: string;
  relation?: Relation;
}

/** Keys: Pset.Property, @Attribute, classification, material, partOf. */
export type Conditions = Record<string, ValueConstraint | ClassificationConstraint | PartOfConstraint>;

export interface Selector {
  class: string | string[];
  exactClass?: boolean;
  predefinedType?: string | string[];
  where?: Conditions;
}

export type PhaseCondition = string | string[] | { from?: string; to?: string };

export interface When {
  phase?: PhaseCondition;
  discipline?: string | string[];
}

export interface Source {
  document?: string;
  edition?: string;
  section?: string;
  page?: string | number;
  url?: string;
}

export interface Requirement {
  id: string;
  title: string;
  description?: string;
  source?: Source;
  severity?: Severity;
  when?: When;
  for: Selector;
  require?: Conditions;
  prohibited?: true;
  message?: string;
}

export type PathList = string | string[];
export type ExtendsEntry = string | { profile: string; as?: string };
export type PhaseScheme = "hoai" | string[];

export interface ProfileDocument {
  bimlint: "0.1";
  profile: {
    id: string;
    prefix: string;
    version: string;
    title: string;
    description?: string;
    publisher?: string;
    source?: Source;
    status?: "community" | "verified" | "official";
    license?: string;
    ifc?: string[];
    phaseScheme?: PhaseScheme;
    disciplines?: string[];
  };
  extends?: ExtendsEntry[];
  include?: PathList;
  requirements?: Requirement[];
}

export interface ConfigDocument {
  bimlint: "0.1";
  extends?: ExtendsEntry[];
  context?: Record<string, string>;
  rules?: Record<string, SeveritySetting>;
  overrides?: { for: Selector; rules: Record<string, SeveritySetting> }[];
  requirements?: Requirement[];
  include?: PathList;
  mapping?: PathList;
  exceptions?: PathList;
  baseline?: string;
}

export interface MappingDocument {
  bimlint: "0.1";
  mapping: {
    properties?: Record<string, { revit?: unknown; archicad?: unknown; ifc?: string[] }>;
    classes?: Record<string, string>;
  };
}

export interface ExceptionsDocument {
  bimlint: "0.1";
  exceptions: { rule: string; elements: string[]; reason: string; by?: string; date?: string; until?: string }[];
}

export interface BaselineDocument {
  bimlint: "0.1";
  createdAt?: string;
  fingerprints: string[];
}

export type ModelScalar = string | number | boolean | null;
export type ModelValue = ModelScalar | { value: ModelScalar; unit?: string; dataType?: string; origin?: "instance" | "type" };

export interface Element {
  id: string;
  class: string;
  predefinedType?: string;
  attributes?: Record<string, ModelValue>;
  properties?: Record<string, ModelValue>;
  classifications?: { system: string; code: string; name?: string }[];
  materials?: string[];
  partOf?: { id: string; relation: Relation }[];
  native?: Record<string, unknown>;
}

export type IfcSchema = "IFC2X3" | "IFC4" | "IFC4X3_ADD2";

export interface Snapshot {
  bimlint: "0.1";
  model: { schema: IfcSchema; name?: string; source?: Record<string, unknown> };
  elements: Element[];
}

export type Problem =
  | "missing"
  | "empty"
  | "value"
  | "data-type"
  | "prohibited-property"
  | "prohibited-element"
  | "not-part-of"
  | "duplicate";

export interface Diagnostic {
  rule: string;
  severity: Severity;
  element: { id: string; class: string; name?: string };
  subject: string | null;
  problem: Problem;
  expected?: ValueConstraint;
  actual?: ModelScalar;
  message: string;
  source?: Source;
  fingerprint: string;
}

export interface RuleResult {
  id: string;
  title?: string;
  severity?: SeveritySetting;
  applied: boolean;
  reason?: "off" | "phase" | "discipline";
  checked?: number;
  passed?: number;
  failed?: number;
  suppressed?: number;
}

export interface Report {
  bimlint: "0.1";
  tool?: { name: string; version: string };
  model?: Record<string, unknown>;
  context?: Record<string, string>;
  profiles?: { id: string; version: string; prefix: string; source?: Source }[];
  summary: {
    elements: number;
    elementsChecked?: number;
    elementsPassed?: number;
    rulesApplied: number;
    rulesSkipped: number;
    errors: number;
    warnings: number;
    infos: number;
    suppressed: number;
  };
  rules?: RuleResult[];
  classes?: { class: string; checked: number; passed: number }[];
  diagnostics: Diagnostic[];
  suppressed?: { rule: string; element: string; by: "exception" | "baseline"; reason?: string }[];
}
