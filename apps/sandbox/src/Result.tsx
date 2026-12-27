// The result of checking a model: numbers, rules, findings.

import { useMemo, useState } from "react";
import type { Diagnostic, RuleResult } from "@bimlint/core";
import { download } from "./download.ts";
import type { CheckResponse } from "./protocol.ts";

export type Done = Extract<CheckResponse, { kind: "done" }>;

export const SEVERITY: Record<string, string> = { error: "Fehler", warning: "Warnung", info: "Hinweis", off: "aus" };
export const SKIPPED: Record<string, string> = { off: "abgeschaltet", phase: "andere Phase", discipline: "andere Disziplin" };
const PAGE = 25;

export function Result({ result, fileName }: { result: Done; fileName: string }) {
  const { report, warnings } = result;
  const [rule, setRule] = useState<string | null>(null);
  const [severity, setSeverity] = useState<string>("alle");
  const [shown, setShown] = useState(PAGE);
  const base = fileName.replace(/\.ifc$/i, "");
  const s = report.summary;

  const diagnostics = useMemo(
    () =>
      report.diagnostics.filter(
        (d) => (rule === null || d.rule === rule) && (severity === "alle" || d.severity === severity),
      ),
    [report, rule, severity],
  );

  return (
    <section className="result">
      <div className="card">
        <div className="result-head">
          <h3>Ergebnis für {fileName}</h3>
          <div className="downloads">
            <button onClick={() => download(`${base}.bericht.html`, result.html, "text/html")}>Bericht (HTML)</button>
            <button onClick={() => download(`${base}.report.json`, JSON.stringify(report, null, 2), "application/json")}>
              Bericht (JSON)
            </button>
            <button onClick={() => download(`${base}.sarif`, result.sarif, "application/sarif+json")}>SARIF</button>
          </div>
        </div>
        <div className="numbers">
          <Stat value={s.errors} label="Fehler" tone={s.errors ? "bad" : "good"} />
          <Stat value={s.warnings} label="Warnungen" tone={s.warnings ? "warn" : "good"} />
          <Stat value={s.infos} label="Hinweise" />
          <Stat
            value={s.elementsChecked ? `${s.elementsPassed ?? 0} / ${s.elementsChecked}` : "0"}
            label="Elemente ohne Befund"
          />
          <Stat value={`${s.rulesApplied}`} label={`Regeln angewandt${s.rulesSkipped ? `, ${s.rulesSkipped} übersprungen` : ""}`} />
        </div>
        <small className="hint">
          {s.elements} Elemente im Modell ({String(report.model?.["schema"] ?? "")}) · gelesen in{" "}
          {(result.timing.readMs / 1000).toFixed(1)} s, geprüft in {(result.timing.checkMs / 1000).toFixed(1)} s
          {s.suppressed ? ` · ${s.suppressed} Befunde durch Ausnahmen unterdrückt` : ""}
        </small>
        {warnings.length ? (
          <ul className="warnings">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="card">
        <h3>Regeln</h3>
        <table className="rules">
          <thead>
            <tr>
              <th>Regel</th>
              <th>Schwere</th>
              <th className="num">geprüft</th>
              <th>erfüllt</th>
            </tr>
          </thead>
          <tbody>
            {(report.rules ?? []).map((r) => (
              <RuleRow
                key={r.id}
                rule={r}
                selected={rule === r.id}
                onSelect={() => {
                  setRule(rule === r.id ? null : r.id);
                  setShown(PAGE);
                }}
              />
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <div className="result-head">
          <h3>
            Befunde {rule ? <code>{rule}</code> : null} <span className="count">{diagnostics.length}</span>
          </h3>
          <div className="filters">
            {rule ? <button onClick={() => setRule(null)}>alle Regeln</button> : null}
            <select value={severity} onChange={(e) => setSeverity(e.target.value)}>
              <option value="alle">alle Schweregrade</option>
              <option value="error">Fehler</option>
              <option value="warning">Warnungen</option>
              <option value="info">Hinweise</option>
            </select>
          </div>
        </div>
        {diagnostics.length === 0 ? (
          <p className="hint">Keine Befunde.</p>
        ) : (
          <table className="diagnostics">
            <thead>
              <tr>
                <th>Schwere</th>
                <th>Element</th>
                <th>Befund</th>
                <th>Quelle</th>
              </tr>
            </thead>
            <tbody>
              {diagnostics.slice(0, shown).map((d) => (
                <DiagnosticRow key={`${d.fingerprint}-${d.element.id}`} d={d} />
              ))}
            </tbody>
          </table>
        )}
        {diagnostics.length > shown ? (
          <button className="more" onClick={() => setShown(shown + PAGE)}>
            {Math.min(PAGE, diagnostics.length - shown)} weitere von {diagnostics.length - shown} anzeigen
          </button>
        ) : null}
      </div>
    </section>
  );
}

function Stat({ value, label, tone }: { value: number | string; label: string; tone?: "good" | "warn" | "bad" }) {
  return (
    <div className={`number ${tone ?? ""}`}>
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

function RuleRow({ rule, selected, onSelect }: { rule: RuleResult; selected: boolean; onSelect: () => void }) {
  if (!rule.applied) {
    return (
      <tr className="skipped">
        <td>
          <code>{rule.id}</code>
          <small>{rule.title}</small>
        </td>
        <td colSpan={3}>übersprungen: {SKIPPED[rule.reason ?? ""] ?? rule.reason}</td>
      </tr>
    );
  }
  const checked = rule.checked ?? 0;
  const passed = rule.passed ?? 0;
  const pct = checked ? Math.round((passed / checked) * 100) : null;
  return (
    <tr className={`${selected ? "selected" : ""} ${rule.failed ? "clickable" : ""}`} onClick={rule.failed ? onSelect : undefined}>
      <td>
        <code>{rule.id}</code>
        <small>{rule.title}</small>
      </td>
      <td>
        <span className={`sev ${rule.severity}`}>{SEVERITY[String(rule.severity)] ?? rule.severity}</span>
      </td>
      <td className="num">{checked}</td>
      <td>
        {pct === null ? (
          <span className="hint">keine passenden Elemente</span>
        ) : (
          <div className="bar" title={`${passed} von ${checked}`}>
            <div className={pct === 100 ? "full" : ""} style={{ width: `${pct}%` }} />
            <span>{pct} %</span>
          </div>
        )}
      </td>
    </tr>
  );
}

function DiagnosticRow({ d }: { d: Diagnostic }) {
  const src = d.source;
  const where = [src?.section && `Abschn. ${src.section}`, src?.page && `S. ${src.page}`].filter(Boolean).join(", ");
  return (
    <tr>
      <td>
        <span className={`sev ${d.severity}`}>{SEVERITY[d.severity]}</span>
      </td>
      <td>
        {d.element.class} {d.element.name ? <strong>{d.element.name}</strong> : null}
        <small>
          <code>{d.element.id}</code>
        </small>
      </td>
      <td>
        {d.message}
        <small>
          <code>{d.rule}</code>
        </small>
      </td>
      <td>
        {src ? (
          src.url ? (
            <a href={src.url} target="_blank" rel="noreferrer">
              {src.document}
            </a>
          ) : (
            src.document
          )
        ) : null}
        {where ? <small>{where}</small> : null}
      </td>
    </tr>
  );
}

