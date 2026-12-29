// Checks of the requirements alone, without a model: what the schema cannot say, and what a check
// would otherwise report only once an element reaches it.

import { HOAI } from "./evaluate.js";
import type { Project, Rule } from "./load.js";
import { IfcClasses, ifcTypeName } from "./ifc.js";
import type { Conditions, IfcSchema, PartOfConstraint, ValueConstraint } from "./model.js";
import { compilePattern } from "./pattern.js";
import { parseQuantity } from "./units.js";

export interface RequirementProblem {
  severity: "error" | "warning";
  /** Full rule id, or undefined for the project itself. */
  rule?: string;
  message: string;
}

const SCHEMAS: IfcSchema[] = ["IFC2X3", "IFC4", "IFC4X3_ADD2"];

/** The problems of a loaded project's requirements, in the order of its rules. */
export function validateRequirements(project: Project): RequirementProblem[] {
  const out: RequirementProblem[] = [];
  const tables = SCHEMAS.map((s) => new IfcClasses(s));
  const knownClass = (cls: string) => tables.some((t) => t.has(cls));

  const phase = project.context["phase"];
  if (phase !== undefined && project.rules.every((r) => r.phaseScheme === "hoai") && !HOAI.includes(phase)) {
    out.push({ severity: "error", message: `context: ${phase} is not a phase (${HOAI.join(", ")})` });
  }
  for (const rule of project.rules) {
    const r = rule.requirement;
    const add = (severity: "error" | "warning", message: string) => out.push({ severity, rule: rule.id, message });
    for (const cls of [r.for.class].flat()) if (!knownClass(cls)) add("warning", `${cls} is not an IFC class`);
    for (const code of phaseCodes(rule)) {
      const order = rule.phaseScheme === "hoai" ? HOAI : rule.phaseScheme;
      if (!order.includes(code)) add("error", `${code} is not a phase (${order.join(", ")})`);
    }
    for (const conditions of [r.for.where, r.require]) {
      for (const [key, c] of Object.entries((conditions ?? {}) as Conditions)) {
        if (key === "partOf") {
          const { class: cls } = c as PartOfConstraint;
          if (!knownClass(cls)) add("warning", `partOf: ${cls} is not an IFC class`);
        } else if (key === "classification") checkValue((c as { code?: ValueConstraint }).code ?? null, `${key}.code`, add);
        else checkValue(c as ValueConstraint, key, add);
      }
    }
  }
  return out;
}

function phaseCodes(rule: Rule): string[] {
  const p = rule.requirement.when?.phase;
  if (p === undefined) return [];
  return typeof p === "string" ? [p] : Array.isArray(p) ? p : [p.from, p.to].filter((x) => x !== undefined);
}

function checkValue(c: ValueConstraint, key: string, add: (severity: "error" | "warning", message: string) => void): void {
  if (c === null || typeof c !== "object" || Array.isArray(c)) return;
  if (c.pattern !== undefined) {
    try {
      compilePattern(c.pattern);
    } catch (e) {
      add("error", `${key}: pattern ${c.pattern} is not a valid XML Schema expression: ${(e as Error).message}`);
    }
  }
  const bounds: Record<string, number> = {};
  const kinds = new Set<string>();
  for (const bound of ["min", "minExclusive", "max", "maxExclusive"] as const) {
    const literal = c[bound];
    if (literal === undefined) continue;
    try {
      const q = parseQuantity(literal);
      if (!q) add("error", `${key}: ${bound} "${literal}" is not a number`);
      else {
        bounds[bound] = q.si;
        kinds.add(q.kind ?? "");
      }
    } catch (e) {
      add("error", `${key}: ${bound}: ${(e as Error).message}`);
    }
  }
  const low = bounds["min"] ?? bounds["minExclusive"];
  const high = bounds["max"] ?? bounds["maxExclusive"];
  if (kinds.size > 1) add("error", `${key}: the bounds have different units`);
  else if (low !== undefined && high !== undefined && low > high) add("error", `${key}: the lower bound is above the upper bound; no value fits`);
  if (c.dataType !== undefined && ifcTypeName(c.dataType) === undefined) add("warning", `${key}: ${c.dataType} is not an IFC data type`);
}
