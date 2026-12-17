// Quantities in constraints (spec 5.3): a number, optionally followed by a unit, converted to SI.

export type Kind =
  | "length"
  | "area"
  | "volume"
  | "mass"
  | "angle"
  | "force"
  | "pressure"
  | "thermal-transmittance"
  | "time";

interface UnitDef {
  kind: Kind;
  factor: number; // to the SI unit
}

const units = new Map<string, UnitDef>();
function add(kind: Kind, factor: number, ...names: string[]): void {
  for (const n of names) units.set(n, { kind, factor });
}
add("length", 1, "m");
add("length", 1e-3, "mm");
add("length", 1e-2, "cm");
add("length", 1e3, "km");
add("area", 1, "m2", "m²");
add("area", 1e-6, "mm2", "mm²");
add("area", 1e-4, "cm2", "cm²");
add("volume", 1, "m3", "m³");
add("volume", 1e-6, "cm3", "cm³");
add("volume", 1e-3, "l");
add("mass", 1, "kg");
add("mass", 1e-3, "g");
add("mass", 1e3, "t");
add("angle", 1, "rad");
add("angle", Math.PI / 180, "deg", "°");
add("force", 1, "N");
add("force", 1e3, "kN");
add("pressure", 1, "Pa");
add("pressure", 1e3, "kPa");
add("pressure", 1e6, "MPa", "N/mm2", "N/mm²");
add("thermal-transmittance", 1, "W/(m2·K)", "W/(m2K)", "W/(m2*K)", "W/(m²·K)", "W/(m²K)", "W/m2K", "W/m²K");
add("time", 1, "s");
add("time", 60, "min");
add("time", 3600, "h");

export function unitOf(name: string): UnitDef | undefined {
  return units.get(name.trim());
}

export interface Quantity {
  /** The value in SI units. */
  si: number;
  /** The unit as written, if any. */
  unit?: string;
  kind?: Kind;
  /** The factor of the written unit to SI (1 without a unit). */
  factor: number;
}

const numberRe = /^(-?[0-9]+(?:\.[0-9]+)?(?:[eE][-+]?[0-9]+)?)\s*(.*)$/;

/**
 * Reads a literal as a quantity. Returns undefined when it is not a number; throws when the unit is
 * unknown (a configuration error, reported by the caller).
 */
export function parseQuantity(literal: string | number): Quantity | undefined {
  if (typeof literal === "number") return { si: literal, factor: 1 };
  const m = numberRe.exec(literal.trim());
  if (!m) return undefined;
  const n = Number(m[1]);
  const unit = m[2]!.trim();
  if (!unit) return { si: n, factor: 1 };
  const def = unitOf(unit);
  if (!def) throw new Error(`unknown unit "${unit}" in "${literal}"`);
  return { si: n * def.factor, unit, kind: def.kind, factor: def.factor };
}

/** Numbers are equal when they differ by at most 1e-6 of the larger magnitude (spec 5.1). */
export function numbersEqual(a: number, b: number): boolean {
  if (a === b) return true;
  return Math.abs(a - b) <= 1e-6 * Math.max(Math.abs(a), Math.abs(b));
}

/** Formats an SI value in the unit of a quantity, for messages. */
export function formatIn(si: number, q?: Quantity): string {
  const factor = q?.factor ?? 1;
  const v = Number((si / factor).toPrecision(6));
  return q?.unit ? `${v} ${q.unit}` : String(v);
}
