// The Revit parameters a project's requirements need, as the files Revit reads: a shared parameter
// file, and the user-defined property sets of the IFC export for sets that are not IFC's own.
//
// The Revit IFC exporter fills a property of a standard set (Pset_*) from a parameter named
// "Set.Property", the names requirements use, so those need no further setting. It refuses to
// define standard sets in the user-defined file, so that file holds only the others.

import { evaluate, parseQuantity, sha256Hex } from "@bimlint/core";
import type { IfcSchema, Project, Scalar, ValueConstraint } from "@bimlint/core";

export type RevitType = "TEXT" | "YESNO" | "INTEGER" | "NUMBER" | "LENGTH" | "AREA" | "VOLUME" | "ANGLE";

export interface NeededParameter {
  /** Set.Property, as the requirements name it. */
  property: string;
  /** The name in Revit: the property, without the characters Revit does not allow. */
  name: string;
  guid: string;
  type: RevitType;
  /** The requirements do not say the type: TEXT is a guess to confirm. */
  typeGuessed: boolean;
  /** The IFC data type the requirements ask for, if they do. */
  dataType?: string;
  classes: string[];
  /** Titles of the requirements that need it. */
  requirements: string[];
}

/** Per rule, whether it applies in the project's context (phase, discipline, rules: off) and its severity. */
export function ruleStates(project: Project): Map<string, { applied: boolean; severity: string; reason?: string }> {
  const { report } = evaluate(project, { bimlint: "0.1", model: { schema: "IFC4" as IfcSchema }, elements: [] });
  return new Map((report.rules ?? []).map((r) => [r.id, { applied: r.applied, severity: r.severity ?? "error", ...(r.reason ? { reason: r.reason } : {}) }]));
}

/** Quantities are calculated by the export, never typed into a parameter. */
const isQuantitySet = (set: string) => /^Qto_/i.test(set) || /^BaseQuantities$/i.test(set);
const isStandardSet = (set: string) => /^Pset_/i.test(set);
const setOf = (property: string) => property.slice(0, property.indexOf("."));

/** The parameters to create. A property the project's mapping finds in Revit already has one. */
export function neededParameters(project: Project, shared?: Map<string, string[]>): { parameters: NeededParameter[]; mapped: string[] } {
  const found = new Map<string, { types: Set<RevitType>; dataType?: string; classes: Set<string>; requirements: Set<string> }>();
  const mapped = new Set<string>();
  const states = ruleStates(project);
  for (const { id, requirement: r } of project.rules) {
    if (!states.get(id)?.applied) continue;
    for (const conditions of [r.for.where, r.require]) {
      for (const [key, constraint] of Object.entries(conditions ?? {})) {
        if (key.startsWith("@") || !key.includes(".") || isQuantitySet(setOf(key))) continue;
        const c = constraint as ValueConstraint;
        if (c && typeof c === "object" && !Array.isArray(c) && c.prohibited) continue;
        if (project.revitMapped.has(key)) {
          mapped.add(key);
          continue;
        }
        const p = found.get(key) ?? { types: new Set(), classes: new Set(), requirements: new Set() };
        found.set(key, p);
        const { type, dataType } = typeOf(c);
        if (type) p.types.add(type);
        if (dataType) p.dataType ??= dataType;
        for (const cls of [r.for.class].flat()) p.classes.add(cls);
        p.requirements.add(r.title);
      }
    }
  }
  const parameters = [...found].sort(([a], [b]) => (a < b ? -1 : 1)).map(([property, p]): NeededParameter => {
    // A data type wins over what a value looks like; contradicting values say nothing.
    const type = (p.dataType && revitType(p.dataType)) || (p.types.size === 1 ? [...p.types][0]! : "TEXT");
    const name = property.replace(/[\\:{}[\]|;<>?`~\t\r\n]/g, "_");
    const known = shared?.get(name);
    return {
      property,
      name,
      guid: known?.length === 1 ? known[0]! : guidOf(name, type),
      type,
      typeGuessed: !p.dataType && p.types.size !== 1,
      ...(p.dataType ? { dataType: p.dataType } : {}),
      classes: [...p.classes].sort(),
      requirements: [...p.requirements],
    };
  });
  return { parameters, mapped: [...mapped].sort() };
}

/** The same name and type give the same GUID in every project and office. */
function guidOf(name: string, type: RevitType): string {
  const h = sha256Hex(`bimlint:revit-shared-parameter:${name}:${type}`);
  // An RFC 9562 UUID, version 8 (custom).
  const variant = ((parseInt(h[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

function revitType(dataType: string): RevitType {
  const t = dataType.toLowerCase().replace(/^ifc/, "").replace(/measure$/, "");
  if (t === "boolean" || t === "logical") return "YESNO";
  if (t === "integer") return "INTEGER";
  if (/^(positive|nonnegative)?length$/.test(t)) return "LENGTH";
  if (t === "area") return "AREA";
  if (t === "volume") return "VOLUME";
  if (/^(positive)?planeangle$/.test(t)) return "ANGLE";
  // As the shared parameter files of the exporter do for every other measure.
  if (/measure$/i.test(dataType) || t === "real") return "NUMBER";
  return "TEXT";
}

/** What the values of a constraint say about the type. */
function typeOf(c: ValueConstraint): { type?: RevitType; dataType?: string } {
  if (c === null) return {};
  const o = typeof c === "object" && !Array.isArray(c) ? c : Array.isArray(c) ? { in: c } : { equals: c };
  if (o.dataType) return { type: revitType(o.dataType), dataType: o.dataType };
  if (o.pattern !== undefined || o.minLength !== undefined || o.maxLength !== undefined) return { type: "TEXT" };
  // Literals of a YAML file arrive as text (spec 2.1): "true", "900 mm", "5".
  const bounds = [o.min, o.max, o.minExclusive, o.maxExclusive].filter((v) => v !== undefined);
  const types = new Set([
    ...bounds.map((v) => literalType(v) ?? "NUMBER"),
    ...[o.equals, ...(o.in ?? [])].filter((v) => v !== undefined).map(literalType),
  ]);
  if (types.size !== 1) return {};
  const [type] = types;
  return type ? { type } : {};
}

/** The type a literal shows; a bare number may be a number or a code, so it shows none. */
function literalType(v: Scalar): RevitType | undefined {
  if (/^(true|false)$/i.test(String(v))) return "YESNO";
  let quantity;
  try {
    quantity = parseQuantity(v as string | number);
  } catch {
    return "TEXT"; // "30 Minuten" is a text, not a quantity.
  }
  if (!quantity) return "TEXT";
  if (!quantity.kind) return undefined;
  return ({ length: "LENGTH", area: "AREA", volume: "VOLUME", angle: "ANGLE" } as Record<string, RevitType>)[quantity.kind] ?? "NUMBER";
}

const clean = (s: string) => s.replace(/[\t\r\n]+/g, " ").trim();

/** The shared parameter file, one group per property set. Write it as UTF-16 LE, as Revit does. */
export function formatSharedParameters(parameters: NeededParameter[]): string {
  const groups = [...new Set(parameters.map((p) => clean(setOf(p.property))))].sort();
  const lines = [
    "# This is a Revit shared parameter file.",
    "# Do not edit manually.",
    "*META\tVERSION\tMINVERSION",
    "META\t2\t1",
    "*GROUP\tID\tNAME",
    ...groups.map((g, i) => `GROUP\t${i + 1}\t${g}`),
    "*PARAM\tGUID\tNAME\tDATATYPE\tDATACATEGORY\tGROUP\tVISIBLE\tDESCRIPTION\tUSERMODIFIABLE",
    ...parameters.map((p) =>
      ["PARAM", p.guid, p.name, p.type, "", groups.indexOf(clean(setOf(p.property))) + 1, 1, clean(p.requirements.join("; ")), 1].join("\t"),
    ),
  ];
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

export function utf16le(text: string): Uint8Array<ArrayBuffer> {
  const out = new DataView(new ArrayBuffer(text.length * 2));
  for (let i = 0; i < text.length; i++) out.setUint16(i * 2, text.charCodeAt(i), true);
  return new Uint8Array(out.buffer);
}

const EXPORT_TYPE: Record<RevitType, string> = {
  TEXT: "Label", YESNO: "Boolean", INTEGER: "Integer", NUMBER: "Real", LENGTH: "Length", AREA: "Area", VOLUME: "Volume", ANGLE: "PlaneAngle",
};

/** The user-defined property sets of the IFC export; undefined when the export needs none. */
export function formatPropertySets(parameters: NeededParameter[]): string | undefined {
  // One block per set and class list: a property is written only on the classes it is asked for.
  const blocks = new Map<string, NeededParameter[]>();
  for (const p of parameters) {
    if (isStandardSet(setOf(p.property))) continue;
    const head = `PropertySet:\t${clean(setOf(p.property))}\tI\t${p.classes.join(",")}`;
    blocks.set(head, [...(blocks.get(head) ?? []), p]);
  }
  if (!blocks.size) return undefined;
  const lines = ["# User-defined property sets for the Revit IFC export, written by bimlint export"];
  for (const [head, list] of blocks) {
    lines.push("", head);
    for (const p of list) {
      const type = p.dataType ? p.dataType.replace(/^Ifc/i, "").replace(/Measure$/i, "") : EXPORT_TYPE[p.type];
      lines.push(`\t${clean(p.property.slice(p.property.indexOf(".") + 1))}\t${type}\t${p.name}`);
    }
  }
  return lines.join("\r\n") + "\r\n";
}
