// Changes of single requirements in the text of a YAML document. Everything else in the file, its
// comments and layout included, stays as it is.

import { Document, isMap, isScalar, isSeq, parseDocument, visit } from "yaml";
import type { YAMLMap, YAMLSeq } from "yaml";
import { ConfigError } from "./errors.js";

const STYLE = { lineWidth: 0, flowCollectionPadding: true } as const;

function open(text: string): { doc: ReturnType<typeof parseDocument>; seq: YAMLSeq | undefined } {
  const doc = parseDocument(text);
  if (doc.errors.length) throw new ConfigError(doc.errors.map((e) => e.message));
  const seq = isMap(doc.contents) ? doc.get("requirements") : undefined;
  return { doc, seq: isSeq(seq) ? seq : undefined };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const idOf = (item: unknown) => (isMap(item) ? String(item.get("id") ?? "") : "");

const ORDER = ["id", "title", "description", "source", "severity", "when", "for", "require", "prohibited", "message"];

/** A requirement as the documentation writes it: `for` and `require` as blocks, everything inside them on one line. */
function created(doc: Document, requirement: object): YAMLMap {
  const node = doc.createNode(requirement) as YAMLMap;
  const block = new Set<unknown>([node, node.get("for", true), node.get("require", true)]);
  visit(node, {
    Collection: (_, n) => {
      if (!block.has(n)) n.flow = true;
    },
  });
  return node;
}

/** The new lines, as they were written before where only spacing differs: `[a, b]` and `[ a, b ]`. */
function keepLayout(before: string[], lines: string[], indent: number): string[] {
  const plain = (l: string) => l.replace(/\s*([[\]{},])\s*/g, "$1").replace(/\s+#/, " #").trim();
  const left = [...before];
  return lines.map((line, i) => {
    const at = left.findIndex((l) => plain(l) === plain(line));
    if (at < 0) return line;
    const old = left.splice(at, 1)[0]!;
    return i ? old : old.slice(indent);
  });
}

/** With sorted keys, to compare. */
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)]));
}

/** Brings a map to a new value. What does not change keeps its place, its layout and its comments. */
function merge(doc: Document, node: YAMLMap, value: Record<string, unknown>, isRequirement = false): void {
  const old = node.toJSON() as Record<string, unknown>;
  const gone = Object.keys(old).filter((k) => !(k in value));
  const added = Object.keys(value).filter((k) => !(k in old));
  // One key for another is a new name: the place and the value stay.
  if (gone.length === 1 && added.length === 1 && !isRequirement) {
    const pair = node.items.find((p) => String(isScalar(p.key) ? p.key.value : p.key) === gone[0])!;
    if (isScalar(pair.key)) {
      pair.key.value = added[0]!;
      old[added[0]!] = old[gone[0]!];
      gone.pop();
    }
  }
  for (const key of gone) node.delete(key);
  for (const [key, next] of Object.entries(value)) {
    if (key in old && same(old[key], next)) continue;
    const current = node.get(key, true) as unknown;
    if (isMap(current) && next !== null && typeof next === "object" && !Array.isArray(next)) {
      merge(doc, current, next as Record<string, unknown>);
    } else if (isScalar(current) && (next === null || typeof next !== "object")) {
      if (typeof current.value !== typeof next) delete current.type;
      delete current.source;
      delete current.format;
      current.value = next;
    } else {
      const fresh = isRequirement ? (created(doc, { [key]: next }).get(key, true) as unknown) : flat(doc.createNode(next));
      if (key in old) {
        const comment = (current as { comment?: string | null } | undefined)?.comment;
        if (comment) (fresh as { comment?: string }).comment = comment;
        node.set(key, fresh);
        continue;
      }
      const pair = doc.createPair(key, fresh);
      const rank = ORDER.indexOf(key);
      const at = isRequirement && rank >= 0 ? node.items.findIndex((p) => ORDER.indexOf(String(isScalar(p.key) ? p.key.value : p.key)) > rank) : -1;
      node.items.splice(at < 0 ? node.items.length : at, 0, pair as (typeof node.items)[number]);
    }
  }
}

function flat<T>(node: T): T {
  if (isMap(node) || isSeq(node)) node.flow = true;
  return node;
}

/** Sets one value of the document, such as ["context", "phase"]. */
export function setValue(text: string, path: string[], value: string): string {
  const doc = parseDocument(text);
  if (doc.errors.length) throw new ConfigError(doc.errors.map((e) => e.message));
  const node = doc.getIn(path, true);
  if (isScalar(node) && node.range && node.range[1] > node.range[0]) {
    const plain = /^[A-Za-z][\w-]*$/.test(value) ? value : JSON.stringify(value);
    return text.slice(0, node.range[0]) + plain + text.slice(node.range[1]);
  }
  for (let i = 1; i < path.length; i++) if (!isMap(doc.getIn(path.slice(0, i)))) doc.setIn(path.slice(0, i), flat(doc.createNode({})));
  doc.setIn(path, value);
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  return doc.toString(STYLE).replace(/\r?\n/g, eol);
}

/** The ids of the requirements written in this file itself. */
export function requirementIds(text: string): string[] {
  return open(text).seq?.items.map(idOf) ?? [];
}

/** Adds a requirement, or replaces the one with the same id. */
export function putRequirement(text: string, requirement: { id: string } & Record<string, unknown>): string {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const { doc, seq } = open(text);
  if (seq && !seq.flow && seq.items.length) {
    const index = seq.items.findIndex((i) => idOf(i) === requirement.id);
    const item = seq.items[index < 0 ? seq.items.length - 1 : index] as YAMLMap;
    const start = item.range![0];
    const end = trimmedEnd(text, start, item.range![2]);
    const lineStart = text.lastIndexOf("\n", start - 1) + 1;
    const dash = text.slice(lineStart, start);
    // "- " and what stands before it; an unusual layout is written anew below.
    if (/^\s*-\s+$/.test(dash)) {
      const node = index < 0 ? created(doc, requirement) : item;
      const before = index < 0 ? [] : text.slice(start, end).split(/\r?\n/).map((l, i) => (i ? l : " ".repeat(dash.length) + l));
      if (index >= 0) {
        if (same(sorted(item.toJSON()), sorted(requirement))) return text;
        merge(doc, item, requirement, true);
      }
      const own = new Document(node).toString(STYLE).trimEnd();
      const lines = own.split("\n").map((l, i) => (i && l ? " ".repeat(dash.length) + l : l));
      const kept = keepLayout(before, lines, dash.length);
      const reread = parseDocument(kept.map((l, i) => (i ? l : " ".repeat(dash.length) + l)).join("\n"));
      const block = (!reread.errors.length && same(sorted(reread.toJSON()), sorted(requirement)) ? kept : lines).join(eol);
      if (index >= 0) return text.slice(0, start) + block + text.slice(end);
      return text.slice(0, end) + eol + (spaced(text, seq) ? eol : "") + dash + block + (end === text.length ? eol : text.slice(end));
    }
  }
  if (!seq && isMap(doc.contents) && !doc.has("requirements")) {
    const list = doc.createNode({ requirements: [] }) as YAMLMap;
    (list.get("requirements") as YAMLSeq).items.push(created(doc, requirement));
    const own = new Document(list).toString(STYLE).trimEnd().replace(/\n/g, eol);
    return text.trimEnd() + eol + eol + own + eol;
  }
  // An empty or flow-style list: through the document, which may normalize the layout.
  if (!isMap(doc.contents)) throw new ConfigError("the document is not a mapping");
  if (!seq) {
    const list = doc.createNode([]) as YAMLSeq;
    list.items.push(created(doc, requirement));
    doc.set("requirements", list);
  } else {
    const index = seq.items.findIndex((i) => idOf(i) === requirement.id);
    if (index >= 0) merge(doc, seq.items[index] as YAMLMap, requirement, true);
    else seq.add(created(doc, requirement));
    seq.flow = false;
  }
  return doc.toString(STYLE).replace(/\r?\n/g, eol);
}

/** Removes a requirement; undefined when the file has none with this id. */
export function removeRequirement(text: string, id: string): string | undefined {
  const { doc, seq } = open(text);
  const index = seq?.items.findIndex((i) => idOf(i) === id) ?? -1;
  if (!seq || index < 0) return undefined;
  const item = seq.items[index] as YAMLMap;
  const start = item.range![0];
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  if (!seq.flow && seq.items.length > 1 && /^\s*-\s+$/.test(text.slice(lineStart, start))) {
    const end = trimmedEnd(text, start, item.range![2]);
    const next = text.indexOf("\n", end);
    const rest = next < 0 ? "" : text.slice(next + 1);
    const before = text.slice(0, lineStart);
    if (!spaced(text, seq)) return before + rest;
    // One of the blank lines around it goes too: the one below, or for the last item the one above.
    const last = index === seq.items.length - 1;
    return last ? before.replace(/\n[ \t]*\r?\n$/, "\n") + rest : before + rest.replace(/^[ \t]*\r?\n/, "");
  }
  seq.delete(index);
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  return doc.toString(STYLE).replace(/\r?\n/g, eol);
}

/** Whether a blank line separates the first two items. */
function spaced(text: string, seq: YAMLSeq): boolean {
  const [a, b] = seq.items as YAMLMap[];
  return b !== undefined && /\n[ \t]*\r?\n/.test(text.slice(trimmedEnd(text, a!.range![0], a!.range![2]), b.range![0]));
}

/** The end of a node without the blank lines and comments that follow it. */
function trimmedEnd(text: string, start: number, end: number): number {
  const lines = text.slice(start, end).split("\n");
  while (lines.length > 1 && /^\s*(#.*)?$/.test(lines.at(-1)!)) lines.pop();
  return start + lines.join("\n").trimEnd().length;
}
