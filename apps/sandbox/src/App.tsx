import { useEffect, useMemo, useRef, useState } from "react";
import type { IfcSchema } from "@bimlint/core";
import { applyEdits, contextOf, NO_EDITS } from "./edit.ts";
import type { Edits } from "./edit.ts";
import { Exports } from "./Exports.tsx";
import { ModelDrop } from "./ModelDrop.tsx";
import { BUILT_IN, projectFromFiles } from "./profiles.ts";
import type { Project } from "./profiles.ts";
import type { CheckRequest, CheckResponse, DescribeRequest, DescribeResponse } from "./protocol.ts";
import { AddParameter, Requirements } from "./Requirements.tsx";
import { Result } from "./Result.tsx";
import type { Done } from "./Result.tsx";

const PHASES = ["LPH1", "LPH2", "LPH3", "LPH4", "LPH5", "LPH6", "LPH7", "LPH8", "LPH9"];
const DISCIPLINES: [string, string][] = [
  ["ARC", "Architektur"],
  ["TRW", "Tragwerksplanung"],
  ["TGA", "Technische Gebäudeausrüstung"],
  ["ELT", "Elektrotechnik"],
  ["HLS", "Heizung, Lüftung, Sanitär"],
];
const REPO = "https://github.com/Nikola1Davydov/bimlint";

type Described = Extract<DescribeResponse, { kind: "described" }>;
type Failed = Extract<CheckResponse, { kind: "failed" }>;
type CheckState =
  | { kind: "idle" }
  | { kind: "running"; step: string }
  | { kind: "done"; result: Done; fileName: string; of: object }
  | { kind: "failed"; failure: Failed };

const STEPS: Record<string, string> = {
  config: "Anforderungen werden gelesen …",
  ifc: "Modell wird gelesen …",
  check: "Modell wird geprüft …",
  wasm: "IFC-Leser wird geladen …",
};

export function App() {
  const [profileId, setProfileId] = useState("einstieg");
  const [own, setOwn] = useState<{ name: string; project: Project; standalone: boolean } | null>(null);
  const [ownError, setOwnError] = useState<string | null>(null);
  const [phase, setPhase] = useState("LPH3");
  const [discipline, setDiscipline] = useState("ARC");
  const [schema, setSchema] = useState<IfcSchema>("IFC4");
  /** Per profile, so that switching between them loses nothing. */
  const [allEdits, setAllEdits] = useState<Record<string, Edits>>({});
  const [view, setView] = useState<Described | null>(null);
  const [problems, setProblems] = useState<string[] | null>(null);
  const [model, setModel] = useState<File | null>(null);
  const [state, setState] = useState<CheckState>({ kind: "idle" });
  const worker = useRef<Worker | null>(null);
  const seq = useRef(0);
  const checking = useRef<{ fileName: string; of: object } | null>(null);

  const chosen = profileId === "eigen" ? own : BUILT_IN.find((p) => p.id === profileId);
  const edits = allEdits[profileId] ?? NO_EDITS;
  const setEdits = (next: Edits) => setAllEdits({ ...allEdits, [profileId]: next });
  const request = useMemo(
    () => (chosen ? { ...applyEdits(chosen.project, edits), context: { phase, discipline } } : null),
    [chosen, edits, phase, discipline],
  );

  useEffect(() => {
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.current = w;
    w.onmessage = (e: MessageEvent<CheckResponse | DescribeResponse>) => {
      const m = e.data;
      if (m.kind === "described" || m.kind === "describe-failed") {
        if (m.seq !== seq.current) return;
        if (m.kind === "described") {
          setView(m);
          setProblems(null);
        } else setProblems(m.problems);
      } else if (m.kind === "progress") setState({ kind: "running", step: STEPS[m.step] ?? "" });
      else if (m.kind === "done") setState({ kind: "done", result: m, ...checking.current! });
      else setState({ kind: "failed", failure: m });
    };
    w.onerror = (e) => setState({ kind: "failed", failure: { kind: "failed", where: "internal", problems: [e.message] } });
    return () => w.terminate();
  }, []);

  useEffect(() => {
    if (!request) return;
    const message: DescribeRequest = { kind: "describe", seq: ++seq.current, schema, ...request };
    worker.current?.postMessage(message);
  }, [request, schema]);

  async function check() {
    if (!model || !request) return;
    setState({ kind: "running", step: STEPS.config! });
    checking.current = { fileName: model.name, of: request };
    try {
      const message: CheckRequest = { kind: "check", ifc: await model.arrayBuffer(), fileName: model.name, ...request };
      worker.current?.postMessage(message, [message.ifc]);
    } catch (e) {
      setState({ kind: "failed", failure: { kind: "failed", where: "ifc", problems: [(e as Error).message] } });
    }
  }

  async function chooseOwn(list: FileList | null) {
    if (!list || list.length === 0) return;
    const files: Record<string, string> = {};
    for (const f of Array.from(list)) {
      if (!/\.(ya?ml|json)$/i.test(f.name)) continue;
      const rel = (f.webkitRelativePath || f.name).replace(/\\/g, "/");
      files[`/eigen/${rel}`] = await f.text();
    }
    // One file on its own may have any name, such as "bimlint (1).yaml".
    const paths = Object.keys(files);
    const p = paths.length === 1 ? { files, config: paths[0]! } : projectFromFiles(files);
    if (typeof p === "string") {
      setOwnError(p);
      return;
    }
    const context = contextOf(p);
    if (context.phase && PHASES.includes(context.phase)) setPhase(context.phase);
    if (context.discipline && DISCIPLINES.some(([code]) => code === context.discipline)) setDiscipline(context.discipline);
    setOwn({ name: p.config.replace(/^\/eigen\//, ""), project: p, standalone: true });
    setOwnError(null);
    setAllEdits({ ...allEdits, eigen: NO_EDITS });
    setProfileId("eigen");
  }

  function toggle(id: string) {
    setEdits({ ...edits, off: edits.off.includes(id) ? edits.off.filter((x) => x !== id) : [...edits.off, id] });
  }

  const applied = view?.requirements.filter((r) => r.applied).length ?? 0;
  const yaml = useMemo(() => {
    if (!chosen?.standalone) return null;
    const p = applyEdits(chosen.project, edits, { phase, discipline });
    return p.files[p.config]!;
  }, [chosen, edits, phase, discipline]);

  return (
    <div className="page">
      <header className="top">
        <div>
          <h1>
            Bimlint <span className="tag">Sandbox</span>
          </h1>
          <p className="lead">
            Welche Parameter braucht das Modell, und wofür? Wählen Sie die Anforderungen aus und laden Sie daraus Revit-Parameter,
            Excel und IDS herunter. Alles läuft in diesem Browser, nichts wird hochgeladen.
          </p>
        </div>
        <a className="repo" href={REPO} target="_blank" rel="noreferrer">
          GitHub
        </a>
      </header>

      <section className="card start">
        <div className="choices">
          {BUILT_IN.map((p) => (
            <label key={p.id} className={`choice ${profileId === p.id ? "on" : ""}`}>
              <input type="radio" name="profile" checked={profileId === p.id} onChange={() => setProfileId(p.id)} />
              <span>
                <strong>{p.title}</strong>
                <small>{p.description}</small>
              </span>
            </label>
          ))}
          <div className={`choice ${profileId === "eigen" ? "on" : ""}`}>
            <input
              type="radio"
              name="profile"
              aria-label="Eigene Anforderungen"
              disabled={!own}
              checked={profileId === "eigen"}
              onChange={() => setProfileId("eigen")}
            />
            <span>
              <strong>Eigene Anforderungen</strong>
              <small>{own ? <>Geöffnet: <code>{own.name}</code></> : <>Eine gespeicherte <code>bimlint.yaml</code> weiterbearbeiten.</>}</small>
              <span className="open">
                <label>
                  Datei öffnen
                  <input type="file" accept=".yaml,.yml" onChange={(e) => void chooseOwn(e.target.files)} />
                </label>
                <label>
                  Ordner mit Profilen
                  <input type="file" webkitdirectory="" multiple onChange={(e) => void chooseOwn(e.target.files)} />
                </label>
              </span>
              {ownError ? <small className="error">{ownError}</small> : null}
            </span>
          </div>
        </div>
        <div className="context">
          <label className="field">
            Leistungsphase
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
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {problems ? <Failure title="Die Anforderungen sind fehlerhaft" problems={problems} /> : null}
      {view && !problems ? (
        <div className="main">
          <section className="card">
            <h2>Was das Modell enthalten muss</h2>
            <p className="hint">
              {applied} Anforderungen, daraus {view.parameterCount} <code className="param">Revit-Parameter</code>. Grau hinterlegte Angaben
              stehen im Modell oder kommen aus der Geometrie und brauchen keinen eigenen Parameter. Häkchen entfernen, was Sie nicht brauchen.
            </p>
            <Requirements
              requirements={view.requirements}
              off={edits.off}
              added={edits.added}
              onToggle={toggle}
              onRemove={(id) => setEdits({ off: edits.off.filter((x) => x !== `local/${id}`), added: edits.added.filter((p) => p.id !== id) })}
            />
            <AddParameter
              onAdd={(p) => {
                const used = new Set([...view.requirements.map((r) => r.id), ...edits.added.map((a) => `local/${a.id}`)]);
                let n = 1;
                while (used.has(`local/eigen-${n}`)) n++;
                setEdits({ ...edits, added: [...edits.added, { ...p, id: `eigen-${n}` }] });
              }}
            />
          </section>
          <Exports view={view} schema={schema} onSchema={setSchema} yaml={yaml} />
        </div>
      ) : null}

      <section className="card check">
        <h2>
          Modell prüfen <span className="optional">optional</span>
        </h2>
        <p className="hint">Sind die Werte ausgefüllt? Ein IFC-Modell gegen die Auswahl oben prüfen. Auch das Modell bleibt auf Ihrem Rechner.</p>
        <div className="check-row">
          <ModelDrop file={model} onFile={setModel} />
          <button className="primary run" disabled={!model || !request || !!problems || state.kind === "running"} onClick={() => void check()}>
            {state.kind === "running" ? "Prüfung läuft …" : "Prüfen"}
          </button>
        </div>
        {state.kind === "running" ? <p className="hint">{state.step}</p> : null}
        {state.kind === "done" && state.of !== request ? (
          <p className="stale">Die Anforderungen wurden seit dieser Prüfung geändert. Bitte erneut prüfen.</p>
        ) : null}
      </section>
      {state.kind === "failed" ? (
        <Failure
          title={
            { config: "Die Anforderungen sind fehlerhaft", ifc: "Das Modell konnte nicht gelesen werden", internal: "Die Prüfung ist abgebrochen" }[
              state.failure.where
            ]
          }
          problems={state.failure.problems}
        />
      ) : null}
      {state.kind === "done" ? <Result result={state.result} fileName={state.fileName} /> : null}

      <footer>
        Bimlint ist ein offenes Format für prüfbare BIM-Anforderungen (MIT).{" "}
        <a href={`${REPO}/blob/main/docs/de/schnellstart.md`} target="_blank" rel="noreferrer">
          Schnellstart
        </a>{" "}
        ·{" "}
        <a href="https://www.npmjs.com/package/bimlint" target="_blank" rel="noreferrer">
          Kommandozeile: npx bimlint
        </a>
      </footer>
    </div>
  );
}

function Failure({ title, problems }: { title: string; problems: string[] }) {
  return (
    <section className="card failure">
      <h2>{title}</h2>
      <ul>
        {problems.map((p, i) => (
          <li key={i}>
            <code>{p}</code>
          </li>
        ))}
      </ul>
    </section>
  );
}
