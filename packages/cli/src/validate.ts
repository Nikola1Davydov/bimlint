// The requirements checked by themselves, for people, agents and editors.

import { ConfigError, loadProject, validateRequirements } from "@bimlint/core";
import type { ProjectFs } from "@bimlint/core";
import { neededParameters } from "./revit-files.js";
import { inScope } from "./scope.js";

export interface ValidationProblem {
  severity: "error" | "warning";
  file?: string;
  line?: number;
  rule?: string;
  message: string;
  /** Everything above in one line. */
  text: string;
}

export interface Validation {
  valid: boolean;
  requirements: number;
  /** Shared parameters Revit needs, for all phases and disciplines unless the context given here narrows them. */
  revitParameters: number;
  problems: ValidationProblem[];
}

export function validateFile(config: string, context: Record<string, string> = {}, fs?: ProjectFs): Validation {
  const failed = (e: unknown): Validation => {
    if (!(e instanceof ConfigError)) throw e;
    const problems = e.details.map((p, i): ValidationProblem => ({ severity: "error", ...p, text: e.problems[i]! }));
    return { valid: false, requirements: 0, revitParameters: 0, problems };
  };
  let project;
  try {
    project = loadProject(config, { context, ...(fs ? { fs } : {}) });
  } catch (e) {
    return failed(e);
  }
  const problems = validateRequirements(project).map(
    (p): ValidationProblem => ({ ...p, text: p.rule ? `${p.rule}: ${p.message}` : p.message }),
  );
  if (problems.some((p) => p.severity === "error")) return { valid: false, requirements: project.rules.length, revitParameters: 0, problems };
  try {
    const { parameters } = neededParameters(project.rules.length ? inScope(project, context) : project);
    for (const p of parameters.filter((p) => p.typeGuessed)) {
      const message = `${p.property}: no dataType, so its Revit parameter becomes text; Revit cannot change that later`;
      problems.push({ severity: "warning", message, text: message });
    }
    return { valid: true, requirements: project.rules.length, revitParameters: parameters.length, problems };
  } catch (e) {
    return failed(e);
  }
}
