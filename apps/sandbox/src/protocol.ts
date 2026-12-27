// Messages between the page and the worker.

import type { IfcSchema, NotCarried, Report } from "@bimlint/core";
import type { ConditionView, RequirementView } from "../../../packages/cli/src/requirements-xlsx.ts";

export interface ProjectRequest {
  /** The project's documents: path -> text, POSIX paths. */
  files: Record<string, string>;
  /** Path of bimlint.yaml among `files`. */
  config: string;
  /** Overrides keys of the configuration's context. */
  context: Record<string, string>;
}

/** Explain the requirements and build the files made from them; needs no model. */
export interface DescribeRequest extends ProjectRequest {
  kind: "describe";
  /** Given back in the answer: only the latest one counts. */
  seq: number;
  /** The IFC version of the IDS file. */
  schema: IfcSchema;
}

export interface CheckRequest extends ProjectRequest {
  kind: "check";
  ifc: ArrayBuffer;
  fileName: string;
}

/** The Revit parameter a condition needs; undefined when the value is in every model or calculated. */
export interface ParameterView {
  name: string;
  type: string;
  typeGuessed: boolean;
}

export interface RequirementCard extends RequirementView {
  where: (ConditionView & { parameter?: ParameterView })[];
  conditions: (ConditionView & { parameter?: ParameterView })[];
}

export type DescribeResponse =
  | {
      kind: "described";
      seq: number;
      requirements: RequirementCard[];
      parameterCount: number;
      excel: Uint8Array<ArrayBuffer>;
      ids: { xml: string; notCarried: NotCarried[] } | { error: string };
      revitParameters?: Uint8Array<ArrayBuffer>;
      revitPropertySets?: string;
    }
  | { kind: "describe-failed"; seq: number; problems: string[] };

export type CheckResponse =
  | { kind: "progress"; step: "wasm" | "ifc" | "check" }
  | {
      kind: "done";
      report: Report;
      warnings: string[];
      sarif: string;
      html: string;
      timing: { readMs: number; checkMs: number };
    }
  | { kind: "failed"; where: "ifc" | "config" | "internal"; problems: string[] };
