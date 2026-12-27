// The requirements as an Excel workbook, for people who do not read YAML: one row per rule and
// condition, and the Revit parameters they need.

import type { ClassificationConstraint, Conditions, Language, PartOfConstraint, Project, Requirement, ValueConstraint } from "@bimlint/core";
import { ruleStates } from "./revit-files.js";
import type { NeededParameter, RevitType } from "./revit-files.js";
import { workbook } from "./xlsx.js";

const TEXT = {
  en: {
    sheets: ["Requirements", "Revit parameters"],
    columns: ["Rule", "Requirement", "IFC class", "Only where", "Property set", "Property", "Expected", "Data type", "Severity", "Phase", "Discipline", "Applies now", "Source"],
    parameters: ["Parameter", "Type in Revit", "For IFC classes", "Needed by", "GUID"],
    severity: { error: "error", warning: "warning", info: "info", off: "off" } as Record<string, string>,
    attribute: "(attribute)", classification: "Classification", material: "Material", partOf: "Part of",
    filled: "filled in", oneOf: "one of: ", pattern: "pattern ", unique: "unique", optional: "if present: ", mustNot: "must not be present",
    noElements: "no such elements", characters: "characters", yes: "yes", no: "no", from: "from ", to: "to ", page: "p. ", exact: " (without subtypes)",
    guessed: " (not stated, please check)", type: { TEXT: "Text", YESNO: "Yes/No", INTEGER: "Integer", NUMBER: "Number", LENGTH: "Length", AREA: "Area", VOLUME: "Volume", ANGLE: "Angle" },
  },
  de: {
    sheets: ["Anforderungen", "Revit-Parameter"],
    columns: ["Regel", "Anforderung", "IFC-Klasse", "Nur wenn", "Eigenschaftensatz", "Eigenschaft", "Erwartet", "Datentyp", "Schweregrad", "Leistungsphase", "Disziplin", "Gilt aktuell", "Quelle"],
    parameters: ["Parameter", "Typ in Revit", "Für IFC-Klassen", "Benötigt für", "GUID"],
    severity: { error: "Fehler", warning: "Warnung", info: "Hinweis", off: "aus" } as Record<string, string>,
    attribute: "(Attribut)", classification: "Klassifikation", material: "Material", partOf: "Teil von",
    filled: "ausgefüllt", oneOf: "eines von: ", pattern: "Muster ", unique: "eindeutig", optional: "falls vorhanden: ", mustNot: "darf nicht vorhanden sein",
    noElements: "keine solchen Elemente", characters: "Zeichen", yes: "ja", no: "nein", from: "ab ", to: "bis ", page: "S. ", exact: " (ohne Unterklassen)",
    guessed: " (nicht angegeben, bitte prüfen)", type: { TEXT: "Text", YESNO: "Ja/Nein", INTEGER: "Ganzzahl", NUMBER: "Zahl", LENGTH: "Länge", AREA: "Fläche", VOLUME: "Volumen", ANGLE: "Winkel" },
  },
};
type Texts = (typeof TEXT)["en"];

/** A constraint in words. */
function expected(constraint: ValueConstraint | undefined, t: Texts): string {
  if (constraint === null || constraint === undefined) return t.filled;
  const scalar = (v: string | number | boolean) => (/^true$/i.test(String(v)) ? t.yes : /^false$/i.test(String(v)) ? t.no : String(v));
  if (Array.isArray(constraint)) return t.oneOf + constraint.map(scalar).join(", ");
  if (typeof constraint !== "object") return scalar(constraint);
  const c = constraint;
  if (c.prohibited) return t.mustNot;
  const parts: string[] = [];
  if (c.equals !== undefined) parts.push(scalar(c.equals));
  if (c.in) parts.push(t.oneOf + c.in.map(scalar).join(", "));
  if (c.pattern !== undefined) parts.push(t.pattern + c.pattern);
  if (c.min !== undefined) parts.push(`≥ ${c.min}`);
  if (c.minExclusive !== undefined) parts.push(`> ${c.minExclusive}`);
  if (c.max !== undefined) parts.push(`≤ ${c.max}`);
  if (c.maxExclusive !== undefined) parts.push(`< ${c.maxExclusive}`);
  if (c.minLength !== undefined) parts.push(`≥ ${c.minLength} ${t.characters}`);
  if (c.maxLength !== undefined) parts.push(`≤ ${c.maxLength} ${t.characters}`);
  if (!parts.length) parts.push(t.filled);
  if (c.unique) parts.push(t.unique);
  return (c.optional ? t.optional : "") + parts.join(", ");
}

/** Property set, property, expected value and data type of one condition. */
function condition(key: string, value: Conditions[string], t: Texts): [string, string, string, string] {
  if (key === "classification") {
    const c = value as ClassificationConstraint;
    return ["", `${t.classification} ${c.system}`, expected(c.code, t), ""];
  }
  if (key === "partOf") {
    const c = value as PartOfConstraint;
    return ["", t.partOf, [c.class, c.predefinedType].filter(Boolean).join("."), ""];
  }
  const v = value as ValueConstraint;
  const dataType = v && typeof v === "object" && !Array.isArray(v) ? (v.dataType ?? "") : "";
  if (key === "material") return ["", t.material, expected(v, t), dataType];
  if (key.startsWith("@")) return [t.attribute, key.slice(1), expected(v, t), dataType];
  const dot = key.indexOf(".");
  return [key.slice(0, dot), key.slice(dot + 1), expected(v, t), dataType];
}

function phases(r: Requirement, t: Texts): string {
  const p = r.when?.phase;
  if (p === undefined) return "";
  if (typeof p === "string") return p;
  if (Array.isArray(p)) return p.join(", ");
  return [p.from && t.from + p.from, p.to && t.to + p.to].filter(Boolean).join(" ");
}

/** One thing a requirement asks for, in words. */
export interface ConditionView {
  /** The key of the condition: Set.Property, @Attribute, classification, material or partOf; "" for "no such elements". */
  key: string;
  set: string;
  name: string;
  expected: string;
  dataType: string;
}

export interface RequirementView {
  id: string;
  title: string;
  description?: string;
  classes: string[];
  /** The classes with predefined types, in words. */
  appliesTo: string;
  where: ConditionView[];
  conditions: ConditionView[];
  severity: string;
  phases: string;
  disciplines: string;
  applied: boolean;
  source: string;
}

/** Every requirement of the project in words, for a table or a page. */
export function describeRequirements(project: Project, language: Language): RequirementView[] {
  const t: Texts = TEXT[language];
  const states = ruleStates(project);
  const view = ([key, value]: [string, Conditions[string]]): ConditionView => {
    const [set, name, words, dataType] = condition(key, value, t);
    return { key, set, name, expected: words, dataType };
  };
  return project.rules.map(({ id, requirement: r }): RequirementView => {
    const state = states.get(id);
    const types = [r.for.predefinedType ?? []].flat();
    const classes = [r.for.class].flat();
    const s = r.source;
    return {
      id,
      title: r.title,
      ...(r.description ? { description: r.description } : {}),
      classes,
      appliesTo: classes.join(", ") + (types.length ? ` [${types.join(", ")}]` : "") + (r.for.exactClass ? t.exact : ""),
      where: Object.entries(r.for.where ?? {}).map(view),
      conditions: r.prohibited ? [{ key: "", set: "", name: "", expected: t.noElements, dataType: "" }] : Object.entries(r.require ?? {}).map(view),
      severity: state?.severity ?? "error",
      phases: phases(r, t),
      disciplines: [r.when?.discipline ?? []].flat().join(", "),
      applied: state?.applied ?? false,
      source: [s?.document, s?.edition, s?.section, s?.page !== undefined ? t.page + s.page : undefined].filter(Boolean).join(", "),
    };
  });
}

/** The name of a parameter type in Revit's words. */
export const revitTypeName = (type: RevitType, language: Language): string => TEXT[language].type[type];

/** The bytes of the .xlsx file. */
export function requirementsWorkbook(project: Project, parameters: NeededParameter[], language: Language): Uint8Array<ArrayBuffer> {
  const t: Texts = TEXT[language];
  const rows = describeRequirements(project, language).flatMap((r) => {
    const where = r.where.map((c) => `${c.key.startsWith("@") || !c.set ? c.name : `${c.set}.${c.name}`}: ${c.expected}`).join("\n");
    return r.conditions.map((c) => [
      r.id, r.title, r.appliesTo, where, c.set, c.name, c.expected, c.dataType, t.severity[r.severity]!,
      r.phases, r.disciplines, r.applied ? t.yes : t.no, r.source,
    ]);
  });
  const widths = [26, 44, 26, 32, 24, 24, 32, 18, 13, 15, 12, 12, 34];
  return workbook([
    { name: t.sheets[0]!, columns: t.columns.map((title, i) => ({ title, width: widths[i]! })), rows },
    {
      name: t.sheets[1]!,
      columns: t.parameters.map((title, i) => ({ title, width: [40, 34, 34, 60, 40][i]! })),
      rows: parameters.map((p) => [p.name, t.type[p.type] + (p.typeGuessed ? t.guessed : ""), p.classes.join(", "), p.requirements.join("\n"), p.guid]),
    },
  ]);
}
