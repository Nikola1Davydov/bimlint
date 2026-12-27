// What the visitor changes on the page, written into the text of bimlint.yaml. The comments of the file stay.

import { isMap, isSeq, parseDocument } from "yaml";
import type { Project } from "./profiles.ts";

export interface OwnParameter {
  /** Requirement id, without a prefix. */
  id: string;
  title: string;
  class: string;
  /** Set.Property */
  property: string;
  dataType: string;
  /** Allowed values; empty: any value. */
  values: string[];
}

export interface Edits {
  /** Rule ids switched off. */
  off: string[];
  added: OwnParameter[];
}

export const NO_EDITS: Edits = { off: [], added: [] };

/** The project with the edits in its bimlint.yaml. */
export function applyEdits(project: Project, edits: Edits, context?: Record<string, string>): Project {
  if (!edits.off.length && !edits.added.length && !context) return project;
  const doc = parseDocument(project.files[project.config]!);
  // A broken file: the engine says what is wrong with it.
  if (doc.errors.length || !isMap(doc.contents)) return project;
  // A missing or empty key ("rules:") becomes a collection.
  if (edits.off.length && !isMap(doc.get("rules"))) doc.set("rules", doc.createNode({}));
  if (edits.added.length && !isSeq(doc.get("requirements"))) doc.set("requirements", doc.createNode([]));
  if (context && !isMap(doc.get("context"))) doc.set("context", doc.createNode({}));
  for (const id of edits.off) doc.setIn(["rules", id], "off");
  for (const [key, value] of Object.entries(context ?? {})) doc.setIn(["context", key], value);
  for (const p of edits.added) {
    doc.addIn(
      ["requirements"],
      doc.createNode({
        id: p.id,
        title: p.title,
        for: { class: p.class },
        require: { [p.property]: { dataType: p.dataType, ...(p.values.length ? { in: p.values } : {}) } },
      }),
    );
  }
  return { ...project, files: { ...project.files, [project.config]: doc.toString({ lineWidth: 0 }) } };
}

/** The phase and discipline a bimlint.yaml sets. */
export function contextOf(project: Project): { phase?: string; discipline?: string } {
  const doc = parseDocument(project.files[project.config]!);
  const get = (key: string) => {
    const v = isMap(doc.contents) && isMap(doc.get("context")) ? doc.getIn(["context", key]) : undefined;
    return typeof v === "string" ? v : undefined;
  };
  const phase = get("phase");
  const discipline = get("discipline");
  return { ...(phase ? { phase } : {}), ...(discipline ? { discipline } : {}) };
}
