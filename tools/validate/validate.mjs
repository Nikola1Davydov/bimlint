// Validates every Bimlint document under a folder against the JSON Schemas of the repository.
//
// The YAML loader follows the rules of the specification (spec/v0.1, "Documents"):
// one document per file, no anchors, aliases or tags, no duplicate keys, and every
// plain scalar is text except null. Types of configuration fields come from the schema
// (Ajv coerces them); literals in constraints keep their text and are typed later by the
// value they are compared with.
//
// Usage: node validate.mjs <root>

import { readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join, relative, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { parseAllDocuments, visit, isScalar, isAlias, Scalar } from "yaml";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(process.argv[2] ?? join(here, "..", ".."));
const schemaDir = join(root, "schemas", "v0.1");

// File name -> document type.
const roles = [
  [/^bimlint\.ya?ml$/, "config"],
  [/^profile\.ya?ml$/, "profile"],
  [/\.requirements\.ya?ml$/, "requirements"],
  [/\.mapping\.ya?ml$/, "mapping"],
  [/\.exceptions\.ya?ml$/, "exceptions"],
  [/\.snapshot\.json$/, "snapshot"],
  [/\.report\.json$/, "report"],
  [/\.baseline\.json$/, "baseline"],
];

const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, coerceTypes: true, allowUnionTypes: true });
addFormats(ajv);
ajv.addSchema(JSON.parse(readFileSync(join(schemaDir, "bimlint.schema.json"), "utf8")), "bimlint.schema.json");
const validators = Object.fromEntries(
  [...new Set(roles.map(([, t]) => t))].map((t) => [t, ajv.compile(JSON.parse(readFileSync(join(schemaDir, `${t}.schema.json`), "utf8")))]),
);

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else yield path;
  }
}

// Reads a YAML file under the strict rules; returns { data, problems }.
function loadYaml(text) {
  const problems = [];
  const docs = parseAllDocuments(text, { uniqueKeys: true, prettyErrors: true });
  if (!Array.isArray(docs) || docs.length !== 1) {
    return { data: undefined, problems: ["a file holds exactly one YAML document"] };
  }
  const doc = docs[0];
  for (const e of doc.errors) problems.push(e.message);
  const check = (node) => {
    if (isAlias(node)) problems.push(`alias *${node.source} is not allowed`);
    if (node.anchor) problems.push(`anchor &${node.anchor} is not allowed`);
    // The parser sets a tag only when the file writes one.
    if (node.tag) problems.push(`tag ${node.tag} is not allowed`);
  };
  visit(doc, {
    Alias: (_, node) => check(node),
    Map: (_, node) => check(node),
    Seq: (_, node) => check(node),
    Scalar(_, node) {
      check(node);
      // Plain scalars are text, except null.
      if (node.type === Scalar.PLAIN && node.value !== null && typeof node.value !== "string") {
        node.value = node.source;
      }
    },
  });
  return { data: doc.toJS(), problems };
}

let failures = 0;
let checked = 0;
for (const path of walk(root)) {
  const name = basename(path);
  const role = roles.find(([re]) => re.test(name))?.[1];
  if (!role) continue;
  if (relative(root, path).startsWith("tools")) continue;
  checked++;
  const text = readFileSync(path, "utf8");
  let data;
  let problems = [];
  if (path.endsWith(".json")) {
    try {
      data = JSON.parse(text);
    } catch (e) {
      problems.push(e.message);
    }
  } else {
    ({ data, problems } = loadYaml(text));
  }
  const validate = validators[role];
  if (data !== undefined && !validate(data)) {
    for (const e of validate.errors) problems.push(`${e.instancePath || "/"} ${e.message}${e.params ? " " + JSON.stringify(e.params) : ""}`);
  }
  const rel = relative(root, path);
  // Documents in a folder named "invalid" are negative tests: they must be rejected.
  const mustFail = rel.split(/[\\/]/).includes("invalid");
  if (mustFail) {
    if (problems.length) {
      console.log(`ok   ${rel} (${role}, rejected as expected: ${problems[0]})`);
    } else {
      failures++;
      console.log(`FAIL ${rel} (${role}) was accepted but must be rejected`);
    }
  } else if (problems.length) {
    failures++;
    console.log(`FAIL ${rel} (${role})`);
    for (const p of problems) console.log(`     ${p}`);
  } else {
    console.log(`ok   ${rel} (${role})`);
  }
}

console.log(`\n${checked} documents, ${failures} failed`);
process.exit(failures || checked === 0 ? 1 : 0);
