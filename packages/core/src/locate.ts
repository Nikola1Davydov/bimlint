// The line of a value in a YAML text, by its JSON pointer.

import { isMap, isNode, isScalar, isSeq, LineCounter, parseDocument } from "yaml";

/** Finds lines; a pointer that leads nowhere gives the line of the nearest parent that exists. */
export function lineFinder(text: string): (pointer: string, key?: string) => number | undefined {
  const lines = new LineCounter();
  const doc = parseDocument(text, { lineCounter: lines });
  return (pointer, key) => {
    const parts = pointer.split("/").slice(1).map((p) => p.replace(/~1/g, "/").replace(/~0/g, "~"));
    if (key !== undefined) parts.push(key);
    let node: unknown = doc.contents;
    let offset = isNode(node) ? node.range?.[0] : undefined;
    for (const part of parts) {
      let next: unknown;
      if (isMap(node)) {
        const pair = node.items.find((p) => String(isScalar(p.key) ? p.key.value : p.key) === part);
        if (!pair) break;
        if (isNode(pair.key)) offset = pair.key.range?.[0] ?? offset;
        next = pair.value;
      } else if (isSeq(node)) {
        next = node.items[Number(part)];
        if (isNode(next)) offset = next.range?.[0] ?? offset;
      }
      if (!isNode(next)) break;
      node = next;
    }
    return offset === undefined ? undefined : lines.linePos(offset).line;
  };
}
