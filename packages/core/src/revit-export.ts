// A mapping from the Revit IFC exporter's user-defined property set file (spec 7.5), and the
// properties a project's requirements read.
//
// The exporter's file ("User-defined property sets" in the IFC export settings) is tab-separated:
//   PropertySet:  <set name>  <I|T>  <IfcClass>,<IfcClass>…
//   	<property>  <data type>  [<Revit parameter>, when it differs from the property]
// Lines starting with # are comments.

import { IfcClasses } from "./ifc.js";
import type { Project } from "./load.js";
import type { Conditions } from "./model.js";

export type RevitBinding = "instance" | "type";

export interface ExportPropertySet {
  name: string;
  binding: RevitBinding;
  classes: string[];
  line: number;
  properties: { name: string; dataType: string; parameter: string; line: number }[];
}

export interface ParsedPropertySets {
  sets: ExportPropertySet[];
  /** Lines that cannot be read, and sets whose name the format cannot express. */
  problems: string[];
}

/** Reads the exporter's user-defined property set file. */
export function parseUserDefinedPropertySets(text: string): ParsedPropertySets {
  const sets: ExportPropertySet[] = [];
  const problems: string[] = [];
  let current: ExportPropertySet | undefined;
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1;
    if (!raw.trim() || raw.trimStart().startsWith("#")) return;
    const head = /^\s*PropertySet:\s*(.*)$/i.exec(raw);
    if (head) {
      const parts = head[1]!.split(/\t+|\s{2,}/).map((p) => p.trim()).filter(Boolean);
      let [name, kind, ...rest] = parts;
      // Some files separate the fields by single spaces: name, I|T, classes.
      if (parts.length === 1) [name, kind, ...rest] = head[1]!.trim().split(/\s+/);
      const binding = /^i(nstance)?$/i.test(kind ?? "") ? "instance" : /^t(ype)?$/i.test(kind ?? "") ? "type" : undefined;
      if (!name || !binding) {
        problems.push(`line ${line}: a PropertySet line needs a name and I or T`);
        current = undefined;
        return;
      }
      const classes = rest.join(",").split(/[,\s]+/).filter(Boolean);
      current = { name, binding, classes, line, properties: [] };
      // In Set.Property the set ends at the first dot, and @ starts an attribute (spec 4.2).
      if (/^@|\./.test(name)) problems.push(`line ${line}: set "${name}" is left out: a set name must not contain "." or start with "@"`);
      else sets.push(current);
      return;
    }
    if (/^\s/.test(raw) && current) {
      const fields = raw.trim().split(/\t+/).map((f) => f.trim());
      // Without tabs: property and data type are single words, the rest is the parameter name.
      const [name, dataType, ...parameter] = fields.length > 1 ? fields : raw.trim().split(/\s+/);
      if (!name || !dataType) {
        problems.push(`line ${line}: a property needs a name and a data type`);
        return;
      }
      const revit = (fields.length > 1 ? parameter.join("\t") : parameter.join(" ")).trim();
      current.properties.push({ name, dataType, parameter: revit || name, line });
      return;
    }
    problems.push(`line ${line}: not a PropertySet line nor a property of one`);
  });
  return { sets, problems };
}

/** Reads a Revit shared parameter file: parameter name -> GUIDs (more than one when the name repeats). */
export function parseSharedParameters(text: string): Map<string, string[]> {
  const byName = new Map<string, string[]>();
  for (const raw of text.split(/\r?\n/)) {
    const f = raw.split("\t");
    if (f[0] !== "PARAM" || !f[1] || !f[2]) continue;
    const guid = f[1].trim().toLowerCase();
    const name = f[2];
    byName.set(name, [...(byName.get(name) ?? []), guid]);
  }
  return byName;
}

/**
 * Built-in parameters by the name English Revit shows. Only names that mean one parameter;
 * Fire Rating depends on the category. Other languages: write `builtin` by hand.
 */
const BUILTIN = new Map<string, string | ((classes: string[]) => string[])>([
  ["Mark", "ALL_MODEL_MARK"],
  ["Type Mark", "ALL_MODEL_TYPE_MARK"],
  ["Comments", "ALL_MODEL_INSTANCE_COMMENTS"],
  ["Type Comments", "ALL_MODEL_TYPE_COMMENTS"],
  ["Function", "FUNCTION_PARAM"],
  ["Fire Rating", fireRating],
]);

/** Doors have their own parameter. A set for doors and others, or for a supertype, needs both. */
function fireRating(classes: string[]): string[] {
  const isDoor = (c: string) => /^IfcDoor/i.test(c);
  if (classes.length && classes.every(isDoor)) return ["DOOR_FIRE_RATING"];
  const schemas = (["IFC2X3", "IFC4", "IFC4X3_ADD2"] as const).map((s) => new IfcClasses(s));
  const includesDoors = (c: string) => schemas.some((s) => ["IfcDoor", "IfcDoorStyle", "IfcDoorType"].some((door) => s.isA(door, c)));
  if (classes.length && !classes.some((c) => isDoor(c) || includesDoors(c))) return ["FIRE_RATING"];
  return ["DOOR_FIRE_RATING", "FIRE_RATING"];
}

export interface RevitParameter {
  guid?: string;
  builtin?: string;
  name?: string;
  binding?: RevitBinding;
  /** Why it is written so, for a comment next to it. */
  note?: string;
}

export interface MappingEntry {
  property: string;
  /** The parameter; more than one are alternatives in the order of the file. */
  revit: RevitParameter[];
  /** Asked by the project's requirements (only known with `required`). */
  required?: boolean;
}

export interface MappingFromExport {
  entries: MappingEntry[];
  /** Properties the requirements read that the export file does not write. */
  notExported: string[];
}

/**
 * Turns the export's property sets into mapping entries: a shared parameter by its GUID (from the
 * shared parameter file), a built-in parameter by its BuiltInParameter name, others by name.
 * A property the file fills from several parameters keeps them all, as alternatives.
 */
export function mappingFromRevitExport(
  parsed: ParsedPropertySets,
  options: { shared?: Map<string, string[]>; required?: string[] } = {},
): MappingFromExport {
  const byKey = new Map<string, Map<string, RevitParameter>>();
  for (const set of parsed.sets) {
    for (const p of set.properties) {
      const key = `${set.name}.${p.name}`;
      const parameters = byKey.get(key) ?? new Map<string, RevitParameter>();
      byKey.set(key, parameters);
      for (const r of describe(p.parameter, set.classes, options.shared)) {
        const id = r.guid ?? r.builtin ?? `name:${r.name}`;
        const known = parameters.get(id);
        // T: the value of the type. I says only that the set is attached to the element; the
        // parameter may still be one of its type, so no binding: the effective value.
        if (!known) parameters.set(id, set.binding === "type" ? { ...r, binding: "type" } : r);
        else if (set.binding !== "type") delete known.binding;
      }
    }
  }
  const required = options.required ? new Set(options.required) : undefined;
  const entries: MappingEntry[] = [...byKey].map(([property, parameters]) => ({
    property,
    revit: [...parameters.values()],
    ...(required ? { required: required.has(property) } : {}),
  }));
  entries.sort((a, b) => Number(b.required ?? false) - Number(a.required ?? false) || a.property.localeCompare(b.property));
  const notExported = required ? [...required].filter((r) => !byKey.has(r)).sort() : [];
  return { entries, notExported };
}

function describe(parameter: string, classes: string[], shared?: Map<string, string[]>): RevitParameter[] {
  // The exporter's own way to name a built-in parameter: BuiltInParameter.DOOR_FIRE_RATING.
  const named = /^BuiltInParameter\.([A-Z][A-Z0-9_]*)$/i.exec(parameter);
  if (named) return [{ builtin: named[1]!.toUpperCase() }];
  const guids = shared?.get(parameter);
  if (guids?.length === 1) return [{ guid: guids[0]!, name: parameter }];
  if (guids && guids.length > 1) {
    return [{ name: parameter, note: `confirm: ${guids.length} shared parameters of this name (${guids.join(", ")})` }];
  }
  const builtin = BUILTIN.get(parameter);
  if (builtin) {
    const names = typeof builtin === "string" ? [builtin] : builtin(classes);
    return names.map((name) => ({ builtin: name, note: `built-in "${parameter}"` }));
  }
  const kinds = "built-in, project or family parameter";
  return [{ name: parameter, note: shared ? `confirm: ${kinds}` : `confirm: shared, ${kinds}` }];
}

/** The mapping document, with a comment per entry. */
export function formatMapping(result: MappingFromExport, header: string[] = []): string {
  const out = [
    "# yaml-language-server: $schema=https://raw.githubusercontent.com/Nikola1Davydov/bimlint/main/schemas/v0.1/mapping.schema.json",
    ...header.map((h) => `# ${h}`),
    'bimlint: "0.1"',
    "mapping:",
    "  properties:",
  ];
  const asked = result.entries.some((e) => e.required !== undefined);
  let group: boolean | undefined;
  for (const e of result.entries) {
    if (asked && e.required !== group) {
      group = e.required;
      out.push(e.required ? "    # Asked by the requirements" : "    # Written by the export, not asked by the requirements");
    }
    out.push(`    ${scalar(e.property)}:`);
    if (e.revit.length === 1) out.push(`      revit: ${flow(e.revit[0]!)}`);
    else out.push("      revit:  # the first that gives a value", ...e.revit.map((r) => `        - ${flow(r)}`));
  }
  if (!result.entries.length) out.push("    {}");
  if (result.notExported.length) {
    out.push("", "# Asked by the requirements, not in this file. The export may still write them: common property", "# sets (Pset_*Common) and base quantities (Qto_*) come from its other options; check an export.");
    for (const p of result.notExported) out.push(`#   ${p}`);
  }
  return out.join("\n") + "\n";
}

/** One parameter as a YAML flow mapping, with its note as a comment. */
function flow(r: RevitParameter): string {
  const fields = [
    r.guid && `guid: ${r.guid}`,
    r.builtin && `builtin: ${r.builtin}`,
    r.name && `name: ${scalar(r.name)}`,
    r.binding && `binding: ${r.binding}`,
  ].filter(Boolean);
  return `{ ${fields.join(", ")} }${r.note ? `  # ${r.note}` : ""}`;
}

/** A YAML scalar: plain where it reads the same, otherwise double-quoted. */
function scalar(s: string): string {
  const plain = /^[\p{L}_][\p{L}\p{N}_ .()\-/]*$/u.test(s) && !/\s$/.test(s) && !/^(true|false|null|yes|no|on|off|~)$/i.test(s);
  return plain ? s : JSON.stringify(s);
}

/**
 * The properties (Set.Property) the project's requirements read: in `for.where` and `require`, and in the
 * conditions of the configuration's overrides.
 */
export function requiredProperties(project: Project): string[] {
  const found = new Set<string>();
  const add = (conditions: Conditions | undefined) => {
    for (const key of Object.keys(conditions ?? {})) {
      if (!key.startsWith("@") && key.includes(".")) found.add(key);
    }
  };
  for (const rule of project.rules) {
    add(rule.requirement.for.where);
    add(rule.requirement.require);
  }
  for (const o of project.overrides) add(o.for.where);
  return [...found].sort();
}
