// The console view of a report. It leads with compliance in plain words (spec 9), then the problems.

import { messages } from "./messages.js";
import type { Language } from "./messages.js";
import type { Report } from "./model.js";

function percent(passed: number, checked: number): string {
  return checked === 0 ? "—" : `${Math.round((passed / checked) * 100)} %`;
}

export function formatConsole(report: Report, language: Language = "en"): string {
  const t = messages(language).console;
  const lines: string[] = [];
  const s = report.summary;
  const profiles = (report.profiles ?? []).map((p) => `${p.id}@${p.version}`).join(", ");
  lines.push(t.checkedAgainst(profiles || undefined, Object.entries(report.context ?? {})));
  if (s.elementsChecked !== undefined && s.elementsPassed !== undefined) {
    lines.push(t.compliance(s.elementsPassed, s.elementsChecked, percent(s.elementsPassed, s.elementsChecked)));
  }
  lines.push("");

  for (const r of report.rules ?? []) {
    if (!r.applied) {
      lines.push(`  -     ${r.title ?? r.id}  [${t.notApplied(r.id, r.reason)}]`);
      continue;
    }
    if (!r.checked) {
      lines.push(`  ·     ${r.title ?? r.id}  [${t.noElements}]`);
      continue;
    }
    const mark = r.failed ? "✗" : "✓";
    lines.push(
      `  ${mark} ${percent(r.passed ?? 0, r.checked ?? 0).padStart(5)} ${r.title ?? r.id}  [${t.counts(r.passed ?? 0, r.checked, r.suppressed ?? 0)}]`,
    );
  }

  if (report.diagnostics.length) {
    lines.push("", t.problems);
    let rule = "";
    for (const d of report.diagnostics) {
      if (d.rule !== rule) {
        rule = d.rule;
        lines.push(`  ${d.rule}`);
      }
      const name = d.element.name ? ` ${d.element.name}` : "";
      lines.push(`    ${t.severity(d.severity).padEnd(7)} ${d.element.class}${name} (${d.element.id}): ${d.message}`);
    }
  }
  lines.push("", t.summary(s));
  return lines.join("\n");
}
