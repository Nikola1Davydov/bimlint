// Generates data/ifc-classes.json, the supertype of every entity of each IFC schema, and
// data/ifc-types.json, the names of the defined types (IfcLabel, IfcLengthMeasure, …), from the
// EXPRESS files of buildingSMART. Only names and inheritance are kept.
//
// Usage: node scripts/gen-ifc-classes.mjs IFC2X3=<path.exp> IFC4=<path.exp> IFC4X3_ADD2=<path.exp>
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = {};
const types = new Set();
for (const arg of process.argv.slice(2)) {
  const [schema, path] = arg.split("=");
  const text = readFileSync(path, "utf8");
  const supertypes = {};
  for (const m of text.matchAll(/ENTITY\s+(\w+)([\s\S]*?);/g)) {
    const sup = /SUBTYPE OF\s*\(\s*(\w+)\s*\)/.exec(m[2]);
    supertypes[m[1]] = sup ? sup[1] : null;
  }
  for (const m of text.matchAll(/^\s*TYPE\s+(\w+)\s*=/gm)) types.add(m[1]);
  out[schema] = Object.fromEntries(Object.entries(supertypes).sort(([a], [b]) => a.localeCompare(b)));
}
writeFileSync(join(here, "..", "data", "ifc-classes.json"), JSON.stringify(out) + "\n");
writeFileSync(join(here, "..", "data", "ifc-types.json"), JSON.stringify([...types].sort()) + "\n");
