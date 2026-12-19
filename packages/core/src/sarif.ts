// SARIF 2.1.0 view of a report (spec 9.5), for code scanning, editors and CI systems that read
// static analysis results. Like the console, it is a view: it adds nothing the report does not say.

import { TOOL } from "./evaluate.js";
import type { Diagnostic, Report, Severity } from "./model.js";

export interface SarifOptions {
  /** The model file as the consumer should open it: a path relative to the repository, or a URI. */
  artifactUri?: string;
  /** The line (1-based) where an element is written in the model file, if known. */
  lineOf?: (elementId: string) => number | undefined;
  /** Where people read about Bimlint. */
  informationUri?: string;
}

const LEVELS: Record<Severity, "error" | "warning" | "note"> = { error: "error", warning: "warning", info: "note" };

function location(elementId: string, name: string | undefined, cls: string | undefined, options: SarifOptions): object {
  const logical = {
    name: name ?? elementId,
    fullyQualifiedName: elementId,
    kind: "element",
    ...(cls ? { decoratedName: `${cls} ${name ?? ""}`.trim() } : {}),
  };
  if (!options.artifactUri) return { logicalLocations: [logical] };
  const line = options.lineOf?.(elementId);
  return {
    physicalLocation: {
      artifactLocation: { uri: options.artifactUri },
      ...(line ? { region: { startLine: line } } : {}),
    },
    logicalLocations: [logical],
  };
}

function result(d: Diagnostic, ruleIndex: Map<string, number>, options: SarifOptions): object {
  const who = [d.element.class, d.element.name].filter(Boolean).join(" ");
  return {
    ruleId: d.rule,
    ...(ruleIndex.has(d.rule) ? { ruleIndex: ruleIndex.get(d.rule) } : {}),
    level: LEVELS[d.severity],
    message: { text: `${who} (${d.element.id}): ${d.message}` },
    locations: [location(d.element.id, d.element.name, d.element.class, options)],
    partialFingerprints: { "bimlint/v1": d.fingerprint },
    properties: {
      problem: d.problem,
      subject: d.subject,
      ...(d.expected !== undefined ? { expected: d.expected } : {}),
      ...(d.actual !== undefined ? { actual: d.actual } : {}),
      ...(d.source ? { source: d.source } : {}),
    },
  };
}

/** The report as one SARIF 2.1.0 log with one run. */
export function formatSarif(report: Report, options: SarifOptions = {}): object {
  const rules = report.rules ?? [];
  const ruleIndex = new Map(rules.map((r, i) => [r.id, i]));
  // The source of a rule is known from its diagnostics; a rule without any has none to show.
  const sources = new Map<string, Diagnostic["source"]>();
  for (const d of report.diagnostics) if (d.source && !sources.has(d.rule)) sources.set(d.rule, d.source);

  const descriptors = rules.map((r) => {
    const source = sources.get(r.id);
    const severity = r.severity && r.severity !== "off" ? r.severity : undefined;
    return {
      id: r.id,
      ...(r.title ? { shortDescription: { text: r.title } } : {}),
      ...(source?.url ? { helpUri: source.url } : {}),
      defaultConfiguration: {
        enabled: r.applied,
        ...(severity ? { level: LEVELS[severity] } : {}),
      },
      properties: {
        applied: r.applied,
        ...(r.reason ? { reason: r.reason } : {}),
        ...(r.checked !== undefined ? { checked: r.checked, passed: r.passed, failed: r.failed, suppressed: r.suppressed } : {}),
        ...(source ? { source } : {}),
      },
    };
  });

  const results = report.diagnostics.map((d) => result(d, ruleIndex, options));
  for (const s of report.suppressed ?? []) {
    const by = s.by === "exception" ? "an exception" : "the baseline";
    results.push({
      ruleId: s.rule,
      ...(ruleIndex.has(s.rule) ? { ruleIndex: ruleIndex.get(s.rule) } : {}),
      level: "none",
      message: { text: `${s.element}: a problem of ${s.rule}, suppressed by ${by}${s.reason ? `: ${s.reason.replace(/\.$/, "")}` : ""}.` },
      locations: [location(s.element, undefined, undefined, options)],
      suppressions: [{ kind: "external", status: "accepted", ...(s.reason ? { justification: s.reason } : {}) }],
    });
  }

  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: report.tool?.name ?? TOOL.name,
            version: report.tool?.version ?? TOOL.version,
            semanticVersion: report.tool?.version ?? TOOL.version,
            ...(options.informationUri ? { informationUri: options.informationUri } : {}),
            rules: descriptors,
          },
        },
        ...(options.artifactUri ? { artifacts: [{ location: { uri: options.artifactUri } }] } : {}),
        invocations: [{ executionSuccessful: true }],
        results,
        properties: {
          bimlint: report.bimlint,
          ...(report.profiles ? { profiles: report.profiles } : {}),
          ...(report.context ? { context: report.context } : {}),
          summary: report.summary,
        },
      },
    ],
  };
}
