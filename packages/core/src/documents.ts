// Reading Bimlint documents: the strict YAML rules (spec 2.1), types from the schema (spec 2.2)
// and validation against the JSON Schemas.

import { Ajv2020 } from "ajv/dist/2020.js";
import type { ErrorObject, ValidateFunction } from "ajv";
import addFormatsModule from "ajv-formats";
import { parseAllDocuments, visit, isAlias, Scalar } from "yaml";
import type { Node } from "yaml";
import { ConfigError } from "./errors.js";
import type { Problem } from "./errors.js";
import { projectFs } from "./fs.js";
import type { ProjectFs } from "./fs.js";
import { lineFinder } from "./locate.js";
import bimlintSchema from "../schemas/v0.1/bimlint.schema.json" with { type: "json" };
import baselineSchema from "../schemas/v0.1/baseline.schema.json" with { type: "json" };
import configSchema from "../schemas/v0.1/config.schema.json" with { type: "json" };
import exceptionsSchema from "../schemas/v0.1/exceptions.schema.json" with { type: "json" };
import mappingSchema from "../schemas/v0.1/mapping.schema.json" with { type: "json" };
import profileSchema from "../schemas/v0.1/profile.schema.json" with { type: "json" };
import reportSchema from "../schemas/v0.1/report.schema.json" with { type: "json" };
import requirementsSchema from "../schemas/v0.1/requirements.schema.json" with { type: "json" };
import snapshotSchema from "../schemas/v0.1/snapshot.schema.json" with { type: "json" };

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

// The schemas are part of the module, so the engine needs no files of its own.
const schemas: Record<DocumentType, object> = {
  baseline: baselineSchema,
  config: configSchema,
  exceptions: exceptionsSchema,
  mapping: mappingSchema,
  profile: profileSchema,
  report: reportSchema,
  requirements: requirementsSchema,
  snapshot: snapshotSchema,
};

function makeAjv(coerceTypes: boolean): Ajv2020 {
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, coerceTypes, allowUnionTypes: true });
  addFormats(ajv);
  ajv.addSchema(bimlintSchema, "bimlint.schema.json");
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
    v = ajv.compile(schemas[type]);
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
  // The parser's message ends with a picture of the place; the line says enough.
  const problems: Problem[] = doc.errors.map((e) => ({
    file,
    ...(e.linePos ? { line: e.linePos[0].line } : {}),
    message: e.message.split("\n")[0]!.replace(/ at line \d+, column \d+:?$/, ""),
  }));
  const add = (message: string) => problems.push({ file, message });
  const check = (node: Node | { source: string }): void => {
    if (isAlias(node)) add(`alias *${node.source} is not allowed`);
    const n = node as { anchor?: string; tag?: string };
    if (n.anchor) add(`anchor &${n.anchor} is not allowed`);
    // The parser sets a tag only when the file writes one.
    if (n.tag) add(`tag ${n.tag} is not allowed`);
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

/** Without the errors that only say that a part, reported by itself, does not fit. */
function readable(errors: ErrorObject[]): ErrorObject[] {
  const wrapper = (e: ErrorObject) => ["oneOf", "anyOf", "if"].includes(e.keyword);
  // A value may have several forms (text, list, object): the forms it is not are no news.
  const isForm = (e: ErrorObject) => e.keyword === "type";
  return errors.filter((e) => !isForm(e) || !errors.some((o) => !wrapper(o) && !isForm(o) && o.instancePath.startsWith(e.instancePath))).filter((e) => !wrapper(e) || !errors.some((o) => !wrapper(o) && o.instancePath.startsWith(e.instancePath)));
}

/** " (door-width)" for a problem inside a requirement. */
function requirementName(data: unknown, pointer: string): string {
  const index = /^\/requirements\/(\d+)/.exec(pointer)?.[1];
  const id = index === undefined ? undefined : (data as { requirements?: { id?: unknown }[] }).requirements?.[Number(index)]?.id;
  return typeof id === "string" ? ` (${id})` : "";
}

/** Validates a document; YAML documents get their field types from the schema, and `text` gives problems their line. */
export function validateDocument<T>(data: unknown, type: DocumentType, file: string, fromYaml: boolean, text?: string): T {
  const validate = validator(type, fromYaml);
  if (!validate(data)) {
    const line = text === undefined ? undefined : lineFinder(text);
    const problems = readable(validate.errors ?? []).map((e): Problem => {
      const extra = e.params["additionalProperty"] as string | undefined;
      const at = line?.(e.instancePath, extra);
      return { file, ...(at ? { line: at } : {}), message: `${e.instancePath || "/"}${requirementName(data, e.instancePath)} ${extra !== undefined ? `unknown key "${extra}"` : (e.message ?? "is invalid")}` };
    });
    throw new ConfigError(problems.filter((p, i) => problems.findIndex((q) => q.message === p.message) === i));
  }
  return data as T;
}

/** Reads and validates a document file: YAML or JSON by its extension. */
export function readDocument<T>(path: string, type: DocumentType, fs?: ProjectFs): T {
  const files = projectFs(fs);
  let text: string;
  try {
    text = files.readText(path);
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
  return validateDocument<T>(parseYaml(text, path), type, path, true, text);
}
