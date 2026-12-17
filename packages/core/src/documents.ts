// Reading Bimlint documents: the strict YAML rules (spec 2.1), types from the schema (spec 2.2)
// and validation against the JSON Schemas.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Ajv2020 } from "ajv/dist/2020.js";
import type { ValidateFunction } from "ajv";
import addFormatsModule from "ajv-formats";
import { parseAllDocuments, visit, isAlias, Scalar } from "yaml";
import type { Node } from "yaml";
import { ConfigError } from "./errors.js";

export type DocumentType =
  | "config"
  | "profile"
  | "requirements"
  | "mapping"
  | "exceptions"
  | "baseline"
  | "snapshot"
  | "report";

// ajv-formats is a CommonJS module; its default export arrives wrapped under NodeNext.
const addFormats = ((addFormatsModule as unknown as { default?: unknown }).default ?? addFormatsModule) as (
  ajv: Ajv2020,
) => Ajv2020;

const here = dirname(fileURLToPath(import.meta.url));
// dist/src -> package root
const schemaDir = join(here, "..", "..", "schemas", "v0.1");

function makeAjv(coerceTypes: boolean): Ajv2020 {
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, coerceTypes, allowUnionTypes: true });
  addFormats(ajv);
  ajv.addSchema(JSON.parse(readFileSync(join(schemaDir, "bimlint.schema.json"), "utf8")), "bimlint.schema.json");
  return ajv;
}

// YAML documents take their types from the schema, so the validator coerces;
// JSON documents are written by programs and must already have the right types.
let yamlAjv: Ajv2020 | undefined;
let jsonAjv: Ajv2020 | undefined;
const compiled = new Map<string, ValidateFunction>();

function validator(type: DocumentType, coerce: boolean): ValidateFunction {
  const key = `${type}:${coerce}`;
  let v = compiled.get(key);
  if (!v) {
    const ajv = coerce ? (yamlAjv ??= makeAjv(true)) : (jsonAjv ??= makeAjv(false));
    v = ajv.compile(JSON.parse(readFileSync(join(schemaDir, `${type}.schema.json`), "utf8")));
    compiled.set(key, v);
  }
  return v;
}

/** Parses YAML under the rules of spec 2.1: every plain scalar is text, except null. */
export function parseYaml(text: string, file: string): unknown {
  const docs = parseAllDocuments(text, { uniqueKeys: true, prettyErrors: true });
  if (!Array.isArray(docs) || docs.length !== 1) {
    throw new ConfigError(`${file}: a file holds exactly one YAML document`);
  }
  const doc = docs[0]!;
  const problems = doc.errors.map((e) => `${file}: ${e.message}`);
  const check = (node: Node | { source: string }): void => {
    if (isAlias(node)) problems.push(`${file}: alias *${node.source} is not allowed`);
    const n = node as { anchor?: string; tag?: string };
    if (n.anchor) problems.push(`${file}: anchor &${n.anchor} is not allowed`);
    // The parser sets a tag only when the file writes one.
    if (n.tag) problems.push(`${file}: tag ${n.tag} is not allowed`);
  };
  visit(doc, {
    Alias: (_, node) => check(node),
    Map: (_, node) => check(node as Node),
    Seq: (_, node) => check(node as Node),
    Scalar(_, node) {
      check(node);
      if (node.type === Scalar.PLAIN && node.value !== null && typeof node.value !== "string") {
        node.value = node.source;
      }
    },
  });
  if (problems.length) throw new ConfigError(problems);
  return doc.toJS();
}

/** Validates a document; YAML documents get their field types from the schema. */
export function validateDocument<T>(data: unknown, type: DocumentType, file: string, fromYaml: boolean): T {
  const validate = validator(type, fromYaml);
  if (!validate(data)) {
    throw new ConfigError(
      (validate.errors ?? []).map((e) => `${file}: ${e.instancePath || "/"} ${e.message ?? "is invalid"}`),
    );
  }
  return data as T;
}

/** Reads and validates a document file: YAML or JSON by its extension. */
export function readDocument<T>(path: string, type: DocumentType): T {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    throw new ConfigError(`${path}: cannot be read`);
  }
  if (path.endsWith(".json")) {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch (e) {
      throw new ConfigError(`${path}: ${(e as Error).message}`);
    }
    return validateDocument<T>(data, type, path, false);
  }
  return validateDocument<T>(parseYaml(text, path), type, path, true);
}
