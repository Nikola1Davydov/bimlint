import { useEffect, useMemo, useRef, useState } from "react";
import type { Diagnostic, RuleResult } from "@bimlint/core";
import { BUILT_IN, projectFromFiles } from "./profiles.ts";
import type { Project } from "./profiles.ts";
import type { CheckRequest, CheckResponse } from "./protocol.ts";

const PHASES = ["LPH1", "LPH2", "LPH3", "LPH4", "LPH5", "LPH6", "LPH7", "LPH8", "LPH9"];
const DISCIPLINES: [string, string][] = [
  ["ARC", "Architektur"],
  ["TRW", "Tragwerksplanung"],
  ["TGA", "Technische Gebäudeausrüstung"],
  ["ELT", "Elektrotechnik"],
  ["HLS", "Heizung, Lüftung, Sanitär"],
];
const REPO = "https://github.com/Nikola1Davydov/bimlint";

type Done = Extract<CheckResponse, { kind: "done" }>;
type Failed = Extract<CheckResponse, { kind: "failed" }>;
type State =
  | { kind: "idle" }
  | { kind: "running"; step: string }
  | { kind: "done"; result: Done; fileName: string }
  | { kind: "failed"; failure: Failed };

const STEPS: Record<string, string> = {
  config: "Anforderungen werden gelesen …",
  ifc: "Modell wird gelesen …",
  check: "Modell wird geprüft …",
  wasm: "IFC-Leser wird geladen …",
};

export function App() {
  const [model, setModel] = useState<File | null>(null);
  const [profileId, setProfileId] = useState<string>("einstieg");
  const [own, setOwn] = useState<{ name: string; project: Project } | null>(null);
  const [ownError, setOwnError] = useState<string | null>(null);
  const [phase, setPhase] = useState("LPH3");
  const [discipline, setDiscipline] = useState("ARC");
  const [state, setState] = useState<State>({ kind: "idle" });
  const worker = useRef<Worker | null>(null);

  useEffect(() => () => worker.current?.terminate(), []);

  const project: Project | null =
    profileId === "eigen" ? (own?.project ?? null) : (BUILT_IN.find((p) => p.id === profileId)?.project ?? null);

  async function run() {
    if (!model || !project) return;
    worker.current ??= new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const w = worker.current;
    setState({ kind: "running", step: STEPS.config! });
    const fileName = model.name;
    w.onmessage = (e: MessageEvent<CheckResponse>) => {
      const m = e.data;
      if (m.kind === "progress") setState({ kind: "running", step: STEPS[m.step] ?? "" });
      else if (m.kind === "done") setState({ kind: "done", result: m, fileName });
      else setState({ kind: "failed", failure: m });
    };
    w.onerror = (e) => setState({ kind: "failed", failure: { kind: "failed", where: "internal", problems: [e.message] } });
    const request: CheckRequest = {
      ifc: await model.arrayBuffer(),
      fileName,
      files: project.files,
      config: project.config,
      context: { phase, discipline },
    };
    w.postMessage(request, [request.ifc]);
  }

  async function chooseOwn(list: FileList | null) {
    if (!list || list.length === 0) return;
    const files: Record<string, string> = {};
    for (const f of Array.from(list)) {
      if (!/\.(ya?ml|json)$/i.test(f.name)) continue;
      const rel = (f.webkitRelativePath || f.name).replace(/\\/g, "/");
      files[`/eigen/${rel}`] = await f.text();
    }
    const p = projectFromFiles(files);
    if (typeof p === "string") {
      setOwn(null);
      setOwnError(p);
    } else {
      setOwn({ name: p.config.replace(/^\/eigen\//, ""), project: p });
      setOwnError(null);
    }
    setProfileId("eigen");
  }

  return (
    <div className="page">
      <header className="top">
        <div>
          <h1>
            Bimlint <span className="tag">Sandbox</span>
          </h1>
          <p className="lead">
            Ein IFC-Modell gegen BIM-Anforderungen prüfen — ohne Installation. Das Modell verlässt Ihren Rechner nicht: die
            Prüfung läuft vollständig in diesem Browser.
          </p>
        </div>
        <a className="repo" href={REPO} target="_blank" rel="noreferrer">
          GitHub
        </a>
      </header>

      <section className="steps">
        <div className="card">
          <h2>1. Modell</h2>
          <DropZone file={model} onFile={setModel} />
        </div>

        <div className="card">
          <h2>2. Anforderungen</h2>
          {BUILT_IN.map((p) => (
            <label key={p.id} className={`choice ${profileId === p.id ? "on" : ""}`}>
              <input type="radio" name="profile" checked={profileId === p.id} onChange={() => setProfileId(p.id)} />
              <span>
                <strong>{p.title}</strong>
                <small>{p.description}</small>
              </span>
            </label>
          ))}
          <label className={`choice ${profileId === "eigen" ? "on" : ""}`}>
            <input type="radio" name="profile" checked={profileId === "eigen"} onChange={() => setProfileId("eigen")} />
            <span>
              <strong>Eigenes Projekt</strong>
              <small>
                Ein Ordner mit <code>bimlint.yaml</code> und seinen Profilen.{" "}
                {own ? <>Gewählt: <code>{own.name}</code></> : null}
              </small>
              <input
                className="folder"
                type="file"
                webkitdirectory=""
                multiple
                onChange={(e) => void chooseOwn(e.target.files)}
              />
              {ownError ? <small className="error">{ownError}</small> : null}
            </span>
          </label>
        </div>

        <div className="card">
          <h2>3. Kontext</h2>
          <label className="field">
            Leistungsphase (HOAI)
            <select value={phase} onChange={(e) => setPhase(e.target.value)}>
              {PHASES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Disziplin
            <select value={discipline} onChange={(e) => setDiscipline(e.target.value)}>
              {DISCIPLINES.map(([code, name]) => (
                <option key={code} value={code}>
                  {code} — {name}
                </option>
              ))}
            </select>
          </label>
          <small className="hint">Anforderungen gelten je nach Phase und Disziplin; die übrigen werden übersprungen.</small>
          <button className="run" disabled={!model || !project || state.kind === "running"} onClick={() => void run()}>
            {state.kind === "running" ? "Prüfung läuft …" : "Prüfen"}
          </button>
        </div>
      </section>

      {state.kind === "running" ? <p className="status">{state.step}</p> : null}
      {state.kind === "failed" ? <Failure failure={state.failure} /> : null}
      {state.kind === "done" ? <Result result={state.result} fileName={state.fileName} /> : null}

      <footer>
        Bimlint ist ein offenes Format für prüfbare BIM-Anforderungen (MIT).{" "}
        <a href={`${REPO}#readme`} target="_blank" rel="noreferrer">
          Mehr erfahren
        </a>{" "}
        ·{" "}
        <a href="https://www.npmjs.com/package/bimlint" target="_blank" rel="noreferrer">
          Kommandozeile: npx bimlint
        </a>
      </footer>
    </div>
  );
}

function DropZone({ file, onFile }: { file: File | null; onFile: (f: File) => void }) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div
      className={`drop ${over ? "over" : ""}`}
      onClick={() => input.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files[0];
        if (f) onFile(f);
      }}
    >
      <input
        ref={input}
        type="file"
        accept=".ifc"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
        }}
      />
      {file ? (
        <>
          <strong>{file.name}</strong>
          <small>{size(file.size)} · zum Ändern klicken oder neue Datei ablegen</small>
        </>
      ) : (
        <>
          <strong>IFC-Datei hier ablegen</strong>
          <small>oder klicken zum Auswählen · IFC2X3, IFC4, IFC4X3</small>
        </>
      )}
    </div>
  );
}

function size(bytes: number): string {
  return bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${(bytes / 1e6).toFixed(1).replace(".", ",")} MB`;
}

function Failure({ failure }: { failure: Failed }) {
  const title = {
    config: "Die Anforderungen sind fehlerhaft",
    ifc: "Das Modell konnte nicht gelesen werden",
    internal: "Die Prüfung ist abgebrochen",
  }[failure.where];
  return (
    <section className="card failure">
      <h2>{title}</h2>
      <ul>
        {failure.problems.map((p, i) => (
          <li key={i}>
            <code>{p}</code>
          </li>
        ))}
      </ul>
    </section>
  );
}

function download(name: string, text: string | Uint8Array<ArrayBuffer>, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const SEVERITY: Record<string, string> = { error: "Fehler", warning: "Warnung", info: "Hinweis", off: "aus" };
const SKIPPED: Record<string, string> = { off: "abgeschaltet", phase: "andere Phase", discipline: "andere Disziplin" };
const PAGE = 200;

function Result({ result, fileName }: { result: Done; fileName: string }) {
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
          <h2>Ergebnis für {fileName}</h2>
          <div className="downloads">
            <button onClick={() => download(`${base}.bericht.html`, result.html, "text/html")}>Bericht (HTML)</button>
            <button onClick={() => download(`${base}.report.json`, JSON.stringify(report, null, 2), "application/json")}>
              Bericht (JSON)
            </button>
            <button onClick={() => download(`${base}.sarif`, result.sarif, "application/sarif+json")}>SARIF</button>
            {"xml" in result.ids ? (
              <button
                title={
                  result.ids.notCarried.length
                    ? `${result.ids.notCarried.length} Teile von Regeln lassen sich in IDS nicht ausdrücken`
                    : undefined
                }
                onClick={() => "xml" in result.ids && download(`${base}.ids`, result.ids.xml, "application/xml")}
              >
                Anforderungen als IDS
              </button>
            ) : null}
            <button onClick={() => download("anforderungen.xlsx", result.excel, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}>
              Anforderungen als Excel
            </button>
            {result.revitParameters ? (
              <button
                title="Gemeinsam genutzte Parameter für die Eigenschaften, die die Anforderungen verlangen"
                onClick={() => result.revitParameters && download("revit-shared-parameters.txt", result.revitParameters, "application/octet-stream")}
              >
                Revit-Parameter (.txt)
              </button>
            ) : null}
            {result.revitPropertySets ? (
              <button
                title="Benutzerdefinierte Eigenschaftensätze für den IFC-Export aus Revit"
                onClick={() => result.revitPropertySets && download("revit-property-sets.txt", result.revitPropertySets, "text/plain")}
              >
                Revit-Eigenschaftensätze (.txt)
              </button>
            ) : null}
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
        <h2>Regeln</h2>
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
          <h2>
            Befunde {rule ? <code>{rule}</code> : null} <span className="count">{diagnostics.length}</span>
          </h2>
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

