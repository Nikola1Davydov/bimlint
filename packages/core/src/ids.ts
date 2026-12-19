// Export of Bimlint requirements to IDS 1.0 (spec 10). An export is made for a context and an IFC
// schema; what IDS cannot say is listed as not carried instead of being dropped silently.

import { evaluate } from "./evaluate.js";
import { IfcClasses } from "./ifc.js";
import type { Project, Rule } from "./load.js";
import type {
  ClassificationConstraint,
  Conditions,
  IfcSchema,
  PartOfConstraint,
  Relation,
  Scalar,
  Selector,
  ValueConstraint,
  ValueConstraintObject,
} from "./model.js";
import { parseQuantity } from "./units.js";

export interface IdsExportOptions {
  /** The IFC schema the IDS is for; subtypes are written out from it. */
  schema: IfcSchema;
  /** The title of the IDS; the first profile's id by default. */
  title?: string;
}

export interface NotCarried {
  rule: string;
  /** What is lost, in words: "unique", "severity", "overrides", a condition key, … */
  what: string;
  /** False when only part of the rule is lost; true when the rule is not exported at all. */
  ruleDropped: boolean;
}

export interface IdsExport {
  xml: string;
  /** Rules that became an IDS specification. */
  exported: string[];
  notCarried: NotCarried[];
}

const RELATIONS: Record<Relation, string> = {
  contained: "IFCRELCONTAINEDINSPATIALSTRUCTURE",
  aggregated: "IFCRELAGGREGATES",
  group: "IFCRELASSIGNSTOGROUP",
  nested: "IFCRELNESTS",
  fills: "IFCRELVOIDSELEMENT IFCRELFILLSELEMENT",
};

/** Thrown inside a rule when a part of it cannot be written; the rule is then not exported. */
class Unsupported extends Error {}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function attrs(a: Record<string, string | undefined>): string {
  return Object.entries(a)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => ` ${k}="${esc(v!)}"`)
    .join("");
}

function normalize(c: ValueConstraint | undefined): ValueConstraintObject {
  if (c === null || c === undefined) return {};
  if (Array.isArray(c)) return { in: c };
  if (typeof c === "object") return c;
  return { equals: c };
}

/** A literal as IDS writes it: numbers in SI units (IDS units.md), booleans in lower case. */
function literal(v: Scalar): { text: string; numeric: boolean } {
  if (typeof v === "boolean") return { text: String(v), numeric: false };
  if (typeof v === "number") return { text: String(v), numeric: true };
  const q = parseQuantity(v);
  if (q && q.unit) return { text: String(Number(q.si.toPrecision(12))), numeric: true };
  return { text: v, numeric: false };
}

function bound(v: number | string): string {
  const q = parseQuantity(v);
  if (!q) throw new Unsupported(`bound ${String(v)} is not a number`);
  return String(Number(q.si.toPrecision(12)));
}

/** The <value> of a facet, or "" for a presence check. */
function idsValue(c: ValueConstraintObject, ind: string): string {
  const parts: string[] = [];
  let numeric = false;
  let textual = false;
  if (c.equals !== undefined) {
    if (Object.keys(c).some((k) => !["equals", "dataType", "optional", "prohibited", "unique"].includes(k))) {
      throw new Unsupported("equals together with other value constraints");
    }
    return `${ind}<value><simpleValue>${esc(literal(c.equals).text)}</simpleValue></value>\n`;
  }
  if (c.in !== undefined) {
    for (const l of c.in) {
      const x = literal(l);
      if (x.numeric) numeric = true;
      else textual = true;
      parts.push(`<xs:enumeration value="${esc(x.text)}"/>`);
    }
  }
  if (c.pattern !== undefined) {
    textual = true;
    parts.push(`<xs:pattern value="${esc(c.pattern)}"/>`);
  }
  const bounds: [keyof ValueConstraintObject, string][] = [
    ["min", "minInclusive"],
    ["max", "maxInclusive"],
    ["minExclusive", "minExclusive"],
    ["maxExclusive", "maxExclusive"],
  ];
  for (const [key, facet] of bounds) {
    const v = c[key] as number | string | undefined;
    if (v === undefined) continue;
    numeric = true;
    parts.push(`<xs:${facet} value="${bound(v)}"/>`);
  }
  if (c.minLength !== undefined) {
    textual = true;
    parts.push(`<xs:minLength value="${c.minLength}"/>`);
  }
  if (c.maxLength !== undefined) {
    textual = true;
    parts.push(`<xs:maxLength value="${c.maxLength}"/>`);
  }
  if (parts.length === 0) return "";
  if (numeric && textual) throw new Unsupported("numeric and text constraints on one value");
  const base = numeric ? "xs:double" : "xs:string";
  return `${ind}<value><xs:restriction base="${base}">${parts.join("")}</xs:restriction></value>\n`;
}

function nameValue(names: string[]): string {
  if (names.length === 1) return `<simpleValue>${esc(names[0]!)}</simpleValue>`;
  return `<xs:restriction base="xs:string">${names.map((n) => `<xs:enumeration value="${esc(n)}"/>`).join("")}</xs:restriction>`;
}

class Writer {
  private readonly classes: IfcClasses;
  readonly notCarried: NotCarried[] = [];

  constructor(
    private readonly project: Project,
    private readonly schema: IfcSchema,
  ) {
    this.classes = new IfcClasses(schema);
  }

  private lose(rule: Rule, what: string): void {
    this.notCarried.push({ rule: rule.id, what, ruleDropped: false });
  }

  /** IDS entity names are upper case and do not include subtypes, so subtypes are listed. */
  private entityNames(classes: string[], exact: boolean): string[] {
    const names = new Set<string>();
    for (const c of classes) {
      for (const n of exact ? [this.classes.canonical(c) ?? c] : this.classes.subtypes(c)) names.add(n.toUpperCase());
    }
    return [...names].sort();
  }

  private entity(tag: string, classes: string[], exact: boolean, predefined: string[] | undefined, ind: string): string {
    let out = `${ind}<${tag}>\n${ind}  <name>${nameValue(this.entityNames(classes, exact))}</name>\n`;
    if (predefined?.length) out += `${ind}  <predefinedType>${nameValue(predefined)}</predefinedType>\n`;
    return out + `${ind}</${tag}>\n`;
  }

  /** One facet. `cardinality` is undefined in the applicability, where IDS has none. */
  private facet(rule: Rule, key: string, constraint: unknown, inApplicability: boolean, ind: string): string {
    const i2 = ind + "  ";
    if (key === "partOf") {
      const c = constraint as PartOfConstraint;
      const relation = c.relation ? RELATIONS[c.relation] : undefined;
      const pre = c.predefinedType ? [c.predefinedType] : undefined;
      return (
        `${ind}<partOf${attrs({ relation, cardinality: inApplicability ? undefined : "required" })}>\n` +
        this.entity("entity", [c.class], false, pre, i2) +
        `${ind}</partOf>\n`
      );
    }
    if (key === "classification") {
      const c = constraint as ClassificationConstraint;
      const v = normalize(c.code);
      this.checkFlags(rule, v, key, inApplicability);
      return (
        `${ind}<classification${attrs({ cardinality: this.cardinality(v, inApplicability) })}>\n` +
        idsValue(v, i2) +
        `${i2}<system><simpleValue>${esc(c.system)}</simpleValue></system>\n` +
        `${ind}</classification>\n`
      );
    }
    const v = normalize(constraint as ValueConstraint);
    this.checkFlags(rule, v, key, inApplicability);
    if (key === "material") {
      return `${ind}<material${attrs({ cardinality: this.cardinality(v, inApplicability) })}>\n${idsValue(v, i2)}${ind}</material>\n`;
    }
    if (key.startsWith("@")) {
      if (v.dataType !== undefined) this.lose(rule, `dataType of ${key} (IDS attribute facets have no data type)`);
      return (
        `${ind}<attribute${attrs({ cardinality: this.cardinality(v, inApplicability) })}>\n` +
        `${i2}<name><simpleValue>${esc(key.slice(1))}</simpleValue></name>\n` +
        idsValue(v, i2) +
        `${ind}</attribute>\n`
      );
    }
    const dot = key.indexOf(".");
    if (dot <= 0) throw new Unsupported(`property ${key} has no property set`);
    if (this.project.aliases.get(key)?.length) {
      this.lose(rule, `the IFC aliases of ${key} (an IDS property facet names one property)`);
    }
    const dataType = v.dataType?.toUpperCase();
    return (
      `${ind}<property${attrs({ dataType, cardinality: this.cardinality(v, inApplicability) })}>\n` +
      `${i2}<propertySet><simpleValue>${esc(key.slice(0, dot))}</simpleValue></propertySet>\n` +
      `${i2}<baseName><simpleValue>${esc(key.slice(dot + 1))}</simpleValue></baseName>\n` +
      idsValue(v, i2) +
      `${ind}</property>\n`
    );
  }

  private checkFlags(rule: Rule, v: ValueConstraintObject, key: string, inApplicability: boolean): void {
    if (v.unique) this.lose(rule, `unique ${key}`);
    if (inApplicability && (v.optional || v.prohibited)) throw new Unsupported(`optional or prohibited ${key} in where`);
  }

  private cardinality(v: ValueConstraintObject, inApplicability: boolean): string | undefined {
    if (inApplicability) return undefined;
    if (v.prohibited) return "prohibited";
    if (v.optional) return "optional";
    return "required";
  }

  private facets(rule: Rule, conditions: Conditions | undefined, inApplicability: boolean, ind: string): string {
    return Object.entries(conditions ?? {})
      .map(([k, c]) => this.facet(rule, k, c, inApplicability, ind))
      .join("");
  }

  specification(rule: Rule): string {
    const r = rule.requirement;
    const s: Selector = r.for;
    const classes = Array.isArray(s.class) ? s.class : [s.class];
    const pre = s.predefinedType === undefined ? undefined : Array.isArray(s.predefinedType) ? s.predefinedType : [s.predefinedType];
    const occurs = r.prohibited ? { minOccurs: "0", maxOccurs: "0" } : { minOccurs: "0", maxOccurs: "unbounded" };
    let out =
      `    <specification${attrs({ name: r.title, ifcVersion: this.schema, identifier: rule.id, description: r.description?.trim(), instructions: r.message?.trim() })}>\n` +
      `      <applicability${attrs(occurs)}>\n` +
      this.entity("entity", classes, s.exactClass === true, pre, "        ") +
      this.facets(rule, s.where, true, "        ") +
      `      </applicability>\n`;
    const req = this.facets(rule, r.require, false, "        ");
    if (req) out += `      <requirements>\n${req}      </requirements>\n`;
    return out + `    </specification>\n`;
  }
}

/** Writes the rules that apply in the project's context as an IDS 1.0 document. */
export function exportIds(project: Project, options: IdsExportOptions): IdsExport {
  const writer = new Writer(project, options.schema);
  // The engine decides which rules apply (context, rules: off); an empty model is enough for that.
  const { report } = evaluate(project, { bimlint: "0.1", model: { schema: options.schema }, elements: [] });
  const applied = new Map((report.rules ?? []).map((r) => [r.id, r]));
  const specs: string[] = [];
  const exported: string[] = [];

  for (const rule of project.rules) {
    if (!applied.get(rule.id)?.applied) continue;
    const mark = writer.notCarried.length;
    try {
      specs.push(writer.specification(rule));
      exported.push(rule.id);
    } catch (e) {
      if (!(e instanceof Unsupported)) throw e;
      writer.notCarried.splice(mark);
      writer.notCarried.push({ rule: rule.id, what: e.message, ruleDropped: true });
    }
  }
  for (const o of project.overrides) {
    for (const id of Object.keys(o.rules)) {
      writer.notCarried.push({ rule: id, what: "severity overrides for some elements", ruleDropped: false });
    }
  }

  const title = options.title ?? project.profiles[0]?.id ?? "Bimlint requirements";
  const context = Object.entries(project.context)
    .map(([k, v]) => `${k} ${v}`)
    .join(", ");
  const description = `Exported by Bimlint for ${options.schema}${context ? `, context ${context}` : ""}. Severity, exceptions, baseline and uniqueness are not part of IDS.`;
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<ids xmlns="http://standards.buildingsmart.org/IDS" xmlns:xs="http://www.w3.org/2001/XMLSchema" ` +
    `xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ` +
    `xsi:schemaLocation="http://standards.buildingsmart.org/IDS http://standards.buildingsmart.org/IDS/1.0/ids.xsd">\n` +
    `  <info>\n    <title>${esc(title)}</title>\n` +
    (project.profiles[0] ? `    <version>${esc(project.profiles[0].version)}</version>\n` : "") +
    `    <description>${esc(description)}</description>\n  </info>\n` +
    `  <specifications>\n${specs.join("")}  </specifications>\n</ids>\n`;
  if (specs.length === 0) {
    // IDS requires at least one specification; an empty export is a usage error of the caller.
    throw new Error("no rule applies in this context, so there is nothing to export");
  }
  return { xml, exported, notCarried: writer.notCarried };
}
