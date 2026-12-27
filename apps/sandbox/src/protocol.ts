// Messages between the page and the check worker.

import type { NotCarried, Report } from "@bimlint/core";

export interface CheckRequest {
  ifc: ArrayBuffer;
  fileName: string;
  /** The project's documents: path -> text, POSIX paths. */
  files: Record<string, string>;
  /** Path of bimlint.yaml among `files`. */
  config: string;
  /** Overrides keys of the configuration's context. */
  context: Record<string, string>;
}

export type CheckResponse =
  | { kind: "progress"; step: "wasm" | "ifc" | "check" }
  | {
      kind: "done";
      report: Report;
      warnings: string[];
      sarif: string;
      html: string;
      ids: { xml: string; exported: number; notCarried: NotCarried[] } | { error: string };
      /** The requirements as Excel, and the files for Revit when the requirements need parameters. */
      excel: Uint8Array<ArrayBuffer>;
      revitParameters?: Uint8Array<ArrayBuffer>;
      revitPropertySets?: string;
      timing: { readMs: number; checkMs: number };
    }
  | { kind: "failed"; where: "ifc" | "config" | "internal"; problems: string[] };
