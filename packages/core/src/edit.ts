// Changes of single requirements in the text of a YAML document. Everything else in the file, its
// comments and layout included, stays as it is.

import { Document, isMap, isSeq, parseDocument } from "yaml";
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
      let node: unknown = doc.createNode(requirement);
      if (index >= 0) {
        // Keep the nodes that do not change, with their comments.
        const old = item.toJSON() as Record<string, unknown>;
        for (const key of Object.keys(old)) if (!(key in requirement)) item.delete(key);
        for (const [key, value] of Object.entries(requirement)) if (!same(old[key], value)) item.set(key, doc.createNode(value));
        node = item;
      }
      const own = new Document(node).toString(STYLE).trimEnd();
      const lines = own.split("\n").map((l, i) => (i && l ? " ".repeat(dash.length) + l : l));
      const block = lines.join(eol);
      if (index >= 0) return text.slice(0, start) + block + text.slice(end);
      return text.slice(0, end) + eol + (spaced(text, seq) ? eol : "") + dash + block + (end === text.length ? eol : text.slice(end));
    }
  }
  if (!seq && isMap(doc.contents) && !doc.has("requirements")) {
    const own = new Document({ requirements: [requirement] }).toString(STYLE).trimEnd().replace(/\n/g, eol);
    return text.trimEnd() + eol + eol + own + eol;
  }
  // An empty or flow-style list: through the document, which may normalize the layout.
  if (!isMap(doc.contents)) throw new ConfigError("the document is not a mapping");
  if (!seq) doc.set("requirements", doc.createNode([requirement]));
  else {
    const index = seq.items.findIndex((i) => idOf(i) === requirement.id);
    if (index >= 0) seq.set(index, doc.createNode(requirement));
    else seq.add(doc.createNode(requirement));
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
