// The texts the engine writes for people: diagnostic messages and warnings, in English and German.
// Rule ids, property names, classes and values stay as the model and the profile write them;
// the language changes only the words around them. Fingerprints do not depend on it.

export type Language = "en" | "de";

export const LANGUAGES: readonly Language[] = ["en", "de"];

export type Bound = "min" | "max" | "minExclusive" | "maxExclusive";

export interface Messages {
  /** A number as people of the language write it (decimal comma in German). */
  number(text: string): string;
  // Labels of conditions that are not a property name.
  classification(system: string): string;
  classificationCode(system: string): string;
  material: string;
  // Diagnostics: `label` is a property, an attribute or one of the labels above; `value` is shown.
  missing(label: string): string;
  empty(label: string): string;
  emptyCode(label: string): string;
  prohibitedProperty(label: string): string;
  dataType(label: string, has: string, expected: string): string;
  notEquals(label: string, value: string, expected: string): string;
  notIn(label: string, value: string, expected: string[]): string;
  noMatch(label: string, value: string, pattern: string): string;
  notNumber(label: string, value: string): string;
  bound(kind: Bound, label: string, value: string, limit: string): string;
  shorter(label: string, value: string, length: number): string;
  longer(label: string, value: string, length: number): string;
  notPartOf(cls: string, part: string, relation?: string): string;
  prohibitedElement(cls: string): string;
  duplicate(label: string, value: string, others: number): string;
  // Warnings.
  schemaMismatch(profile: string, schemas: string[], model: string): string;
  unknownClass(cls: string, schema: string): string;
  noPhase: string;
  noDiscipline: string;
  missingParent(element: string, parent: string): string;
  /** The console view of a report. */
  console: ConsoleTexts;
}

export interface ConsoleTexts {
  checkedAgainst(profiles: string | undefined, context: [string, string][]): string;
  compliance(passed: number, checked: number, percent: string): string;
  notApplied(rule: string, reason: string | undefined): string;
  noElements: string;
  counts(passed: number, checked: number, accepted: number): string;
  problems: string;
  severity(severity: string): string;
  summary(s: {
    errors: number;
    warnings: number;
    infos: number;
    suppressed: number;
    rulesApplied: number;
    rulesSkipped: number;
    elements: number;
  }): string;
}

const en: Messages = {
  number: (text) => text,
  classification: (system) => `classification ${system}`,
  classificationCode: (system) => `classification ${system} code`,
  material: "material",
  missing: (label) => `${label} is missing.`,
  empty: (label) => `${label} is empty.`,
  emptyCode: (label) => `${label} has an empty code.`,
  prohibitedProperty: (label) => `${label} must not be present.`,
  dataType: (label, has, expected) => `${label} has data type ${has}, expected ${expected}.`,
  notEquals: (label, value, expected) => `${label} ${value} is not ${expected}.`,
  notIn: (label, value, expected) => `${label} ${value} is not one of ${expected.join(", ")}.`,
  noMatch: (label, value, pattern) => `${label} ${value} does not match ${pattern}.`,
  notNumber: (label, value) => `${label} ${value} is not a number.`,
  bound: (kind, label, value, limit) =>
    `${label} ${value} ${
      { min: "is below the minimum", max: "is above the maximum", minExclusive: "is not above", maxExclusive: "is not below" }[kind]
    } ${limit}.`,
  shorter: (label, value, length) => `${label} ${value} is shorter than ${length} characters.`,
  longer: (label, value, length) => `${label} ${value} is longer than ${length} characters.`,
  notPartOf: (cls, part, relation) => `${cls} is not part of an ${part}${relation ? ` (${relation})` : ""}.`,
  prohibitedElement: (cls) => `${cls} elements are not allowed.`,
  duplicate: (label, value, others) =>
    `${label} ${value} is also used by ${others} other element${others === 1 ? "" : "s"}.`,
  schemaMismatch: (profile, schemas, model) =>
    `${profile} is written for ${schemas.join(", ")}, the model is ${model}: ` +
    `names it uses (quantity sets, classes, properties) may not exist in this model`,
  unknownClass: (cls, schema) => `${cls} is not a class of ${schema}; it selects only elements of exactly that class`,
  noPhase: "the context has no phase; rules with a phase condition are skipped",
  noDiscipline: "the context has no discipline; rules with a discipline condition are skipped",
  missingParent: (element, parent) => `element ${element} is part of ${parent}, which is not in the snapshot`,
  console: {
    checkedAgainst: (profiles, context) =>
      `Checked against ${profiles ?? "project requirements"}${context.length ? ` (${context.map(([k, v]) => `${k} ${v}`).join(", ")})` : ""}`,
    compliance: (passed, checked, percent) => `${passed} of ${checked} checked elements meet every requirement (${percent}).`,
    notApplied: (rule, reason) => `${rule}, not applied: ${reason}`,
    noElements: "no elements to check",
    counts: (passed, checked, accepted) => `${passed} of ${checked}${accepted ? `, ${accepted} accepted` : ""}`,
    problems: "Problems:",
    severity: (severity) => severity,
    summary: (s) =>
      `${s.errors} errors, ${s.warnings} warnings, ${s.infos} infos, ${s.suppressed} suppressed; ` +
      `${s.rulesApplied} rules applied, ${s.rulesSkipped} skipped, ${s.elements} elements in the model.`,
  },
};

const RELATIONS_DE: Record<string, string> = {
  contained: "enthalten",
  aggregated: "aggregiert",
  nested: "verschachtelt",
  group: "Gruppe",
  fills: "füllt",
};

const CONTEXT_DE: Record<string, string> = { phase: "Leistungsphase", discipline: "Disziplin" };
const SKIPPED_DE: Record<string, string> = { off: "abgeschaltet", phase: "andere Leistungsphase", discipline: "andere Disziplin" };
const SEVERITY_DE: Record<string, string> = { error: "Fehler", warning: "Warnung", info: "Hinweis" };

const de: Messages = {
  number: (text) => text.replace(/(\d)\.(\d)/g, "$1,$2"),
  classification: (system) => `Klassifikation ${system}`,
  classificationCode: (system) => `Code der Klassifikation ${system}`,
  material: "Material",
  missing: (label) => `${label} fehlt.`,
  empty: (label) => `${label} ist leer.`,
  emptyCode: (label) => `${label} hat einen leeren Code.`,
  prohibitedProperty: (label) => `${label} darf nicht vorhanden sein.`,
  dataType: (label, has, expected) => `${label} hat den Datentyp ${has}, erwartet ist ${expected}.`,
  notEquals: (label, value, expected) => `${label} ist ${value}, erwartet ist ${expected}.`,
  notIn: (label, value, expected) => `${label} ist ${value}, erwartet ist einer der Werte ${expected.join(", ")}.`,
  noMatch: (label, value, pattern) => `${label} ${value} entspricht nicht dem Muster ${pattern}.`,
  notNumber: (label, value) => `${label} ${value} ist keine Zahl.`,
  bound: (kind, label, value, limit) =>
    `${label} ${value} ${
      {
        min: "liegt unter dem Mindestwert",
        max: "liegt über dem Höchstwert",
        minExclusive: "ist nicht größer als",
        maxExclusive: "ist nicht kleiner als",
      }[kind]
    } ${limit}.`,
  shorter: (label, value, length) => `${label} ${value} ist kürzer als ${length} Zeichen.`,
  longer: (label, value, length) => `${label} ${value} ist länger als ${length} Zeichen.`,
  notPartOf: (cls, part, relation) =>
    `${cls} ist keinem ${part} zugeordnet${relation ? ` (${RELATIONS_DE[relation] ?? relation})` : ""}.`,
  prohibitedElement: (cls) => `Elemente der Klasse ${cls} sind nicht zulässig.`,
  duplicate: (label, value, others) =>
    `${label} ${value} wird auch von ${others === 1 ? "einem weiteren Element" : `${others} weiteren Elementen`} verwendet.`,
  schemaMismatch: (profile, schemas, model) =>
    `${profile} ist für ${schemas.join(", ")} geschrieben, das Modell ist ${model}: ` +
    `Namen aus dem Profil (Mengen, Klassen, Eigenschaften) gibt es in diesem Modell womöglich nicht`,
  unknownClass: (cls, schema) => `${cls} ist keine Klasse von ${schema}; ausgewählt werden nur Elemente genau dieser Klasse`,
  noPhase: "der Kontext nennt keine Leistungsphase; Regeln mit einer Phasenbedingung werden übersprungen",
  noDiscipline: "der Kontext nennt keine Disziplin; Regeln mit einer Disziplinbedingung werden übersprungen",
  missingParent: (element, parent) => `Element ${element} ist Teil von ${parent}, das nicht im Modell ist`,
  console: {
    checkedAgainst: (profiles, context) =>
      `Geprüft gegen ${profiles ?? "die Projektanforderungen"}${
        context.length ? ` (${context.map(([k, v]) => `${CONTEXT_DE[k] ?? k} ${v}`).join(", ")})` : ""
      }`,
    compliance: (passed, checked, percent) =>
      `${passed} von ${checked} geprüften Elementen erfüllen alle Anforderungen (${percent}).`,
    notApplied: (rule, reason) => `${rule}, nicht angewandt: ${SKIPPED_DE[reason ?? ""] ?? reason}`,
    noElements: "keine Elemente zu prüfen",
    counts: (passed, checked, accepted) => `${passed} von ${checked}${accepted ? `, ${accepted} akzeptiert` : ""}`,
    problems: "Befunde:",
    severity: (severity) => SEVERITY_DE[severity] ?? severity,
    summary: (s) =>
      `${s.errors} Fehler, ${s.warnings} Warnungen, ${s.infos} Hinweise, ${s.suppressed} unterdrückt; ` +
      `${s.rulesApplied} Regeln angewandt, ${s.rulesSkipped} übersprungen, ${s.elements} Elemente im Modell.`,
  },
};

export function messages(language: Language = "en"): Messages {
  return language === "de" ? de : en;
}
