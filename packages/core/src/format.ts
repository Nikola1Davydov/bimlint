// The console view of a report. It leads with compliance in plain words (spec 9), then the problems.

import type { Report } from "./model.js";

function percent(passed: number, checked: number): string {
  return checked === 0 ? "—" : `${Math.round((passed / checked) * 100)} %`;
}

export function formatConsole(report: Report): string {
  const lines: string[] = [];
  const s = report.summary;
  const profiles = (report.profiles ?? []).map((p) => `${p.id}@${p.version}`).join(", ");
  const context = Object.entries(report.context ?? {})
    .map(([k, v]) => `${k} ${v}`)
    .join(", ");
  lines.push(`Checked against ${profiles || "project requirements"}${context ? ` (${context})` : ""}`);
  if (s.elementsChecked !== undefined && s.elementsPassed !== undefined) {
    lines.push(
      `${s.elementsPassed} of ${s.elementsChecked} checked elements meet every requirement (${percent(s.elementsPassed, s.elementsChecked)}).`,
    );
  }
  lines.push("");

  for (const r of report.rules ?? []) {
    if (!r.applied) {
      lines.push(`  -     ${r.title ?? r.id}  [${r.id}, not applied: ${r.reason}]`);
      continue;
    }
    if (!r.checked) {
      lines.push(`  ·     ${r.title ?? r.id}  [no elements to check]`);
      continue;
    }
    const mark = r.failed ? "✗" : "✓";
    const extra = r.suppressed ? `, ${r.suppressed} accepted` : "";
    lines.push(`  ${mark} ${percent(r.passed ?? 0, r.checked ?? 0).padStart(5)} ${r.title ?? r.id}  [${r.passed} of ${r.checked}${extra}]`);
  }

  if (report.diagnostics.length) {
    lines.push("", "Problems:");
    let rule = "";
    for (const d of report.diagnostics) {
      if (d.rule !== rule) {
        rule = d.rule;
        lines.push(`  ${d.rule}`);
      }
      const name = d.element.name ? ` ${d.element.name}` : "";
      lines.push(`    ${d.severity.padEnd(7)} ${d.element.class}${name} (${d.element.id}): ${d.message}`);
    }
  }
  lines.push(
    "",
    `${s.errors} errors, ${s.warnings} warnings, ${s.infos} infos, ${s.suppressed} suppressed; ` +
      `${s.rulesApplied} rules applied, ${s.rulesSkipped} skipped, ${s.elements} elements in the model.`,
  );
  return lines.join("\n");
}
