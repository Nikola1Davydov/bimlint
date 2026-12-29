// Public API of @bimlint/core, the same in Node and in a browser. Files are read through a
// ProjectFs: the disk in Node (index.ts), a MemoryFs in a browser (browser.ts).

import { readDocument } from "./documents.js";
import { evaluate } from "./evaluate.js";
import type { CheckResult, EvaluateOptions } from "./evaluate.js";
import { loadProject } from "./load.js";
import type { LoadOptions } from "./load.js";
import type { Snapshot } from "./model.js";

export { ConfigError } from "./errors.js";
export type { Problem } from "./errors.js";
export { validateRequirements } from "./validate.js";
export type { RequirementProblem } from "./validate.js";
export { putRequirement, removeRequirement, requirementIds, setValue } from "./edit.js";
export { evaluate, fingerprint, TOOL } from "./evaluate.js";
export type { CheckResult, EvaluateOptions } from "./evaluate.js";
export { loadProject } from "./load.js";
export type { LoadOptions, Project, Rule, LoadedProfile } from "./load.js";
export { readDocument, parseYaml, validateDocument } from "./documents.js";
export type { DocumentType } from "./documents.js";
export { MemoryFs, setDefaultFs } from "./fs.js";
export type { ProjectFs } from "./fs.js";
export { sha256Hex } from "./sha256.js";
export { LANGUAGES, messages } from "./messages.js";
export type { Language, Messages } from "./messages.js";
export { formatConsole } from "./format.js";
export { exportIds } from "./ids.js";
export { formatSarif } from "./sarif.js";
export { formatHtml } from "./html.js";
export {
  formatMapping,
  mappingFromRevitExport,
  parseSharedParameters,
  parseUserDefinedPropertySets,
  requiredProperties,
} from "./revit-export.js";
export type { ExportPropertySet, MappingEntry, MappingFromExport, ParsedPropertySets, RevitBinding, RevitParameter } from "./revit-export.js";
export type { HtmlOptions } from "./html.js";
export type { SarifOptions } from "./sarif.js";
export type { IdsExport, IdsExportOptions, NotCarried } from "./ids.js";
export { IfcClasses, ifcTypeName } from "./ifc.js";
export { parseQuantity, unitOf } from "./units.js";
export * from "./model.js";

export interface CheckOptions extends LoadOptions, EvaluateOptions {
  /** Path of bimlint.yaml. */
  config: string;
  /** Path of a *.snapshot.json, or a snapshot an adapter produced in memory. */
  snapshot: string | Snapshot;
}

/** Loads the project, reads the snapshot and checks it. Throws ConfigError when it cannot run. */
export function check(options: CheckOptions): CheckResult {
  const project = loadProject(options.config, options);
  const snapshot =
    typeof options.snapshot === "string" ? readDocument<Snapshot>(options.snapshot, "snapshot", options.fs) : options.snapshot;
  return evaluate(project, snapshot, options);
}
