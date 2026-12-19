// IFC class hierarchy of each schema, generated from the EXPRESS files (scripts/gen-ifc-classes.mjs).

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { IfcSchema } from "./model.js";

const here = dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(readFileSync(join(here, "..", "..", "data", "ifc-classes.json"), "utf8")) as Record<
  IfcSchema,
  Record<string, string | null>
>;

export class IfcClasses {
  private readonly supertypes: Map<string, string | null>;
  private readonly byLowerName: Map<string, string>;

  constructor(readonly schema: IfcSchema) {
    const table = data[schema];
    if (!table) throw new Error(`unknown IFC schema ${schema}`);
    this.supertypes = new Map(Object.entries(table));
    this.byLowerName = new Map([...this.supertypes.keys()].map((n) => [n.toLowerCase(), n]));
  }

  /** The class as the schema spells it, or undefined if the schema has no such class. */
  canonical(name: string): string | undefined {
    return this.byLowerName.get(name.toLowerCase());
  }

  has(name: string): boolean {
    return this.canonical(name) !== undefined;
  }

  /** True when `cls` is `ancestor` or one of its subtypes. Unknown classes match only themselves. */
  isA(cls: string, ancestor: string): boolean {
    const target = this.canonical(ancestor) ?? ancestor;
    let current: string | null | undefined = this.canonical(cls) ?? cls;
    while (current) {
      if (current === target) return true;
      current = this.supertypes.get(current);
    }
    return false;
  }

  /** `cls` and all its subtypes, as the schema spells them; only `cls` when the schema does not know it. */
  subtypes(cls: string): string[] {
    const root = this.canonical(cls);
    if (!root) return [cls];
    return [...this.supertypes.keys()].filter((n) => this.isA(n, root));
  }
}

const typeNames = new Map(
  (JSON.parse(readFileSync(join(here, "..", "..", "data", "ifc-types.json"), "utf8")) as string[]).map((n) => [n.toUpperCase(), n]),
);

/** The defined type (IfcLabel, IfcLengthMeasure, …) as IFC spells it, from any letter case. */
export function ifcTypeName(name: string): string | undefined {
  return typeNames.get(name.toUpperCase());
}
