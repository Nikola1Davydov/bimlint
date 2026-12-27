// The files made from the requirements: what each is for, one button each.

import type { ReactNode } from "react";
import type { IfcSchema } from "@bimlint/core";
import { download } from "./download.ts";
import type { DescribeResponse } from "./protocol.ts";

type Described = Extract<DescribeResponse, { kind: "described" }>;

export function Exports(props: {
  view: Described;
  schema: IfcSchema;
  onSchema: (s: IfcSchema) => void;
  /** The text of bimlint.yaml, when it is usable on its own. */
  yaml: string | null;
}) {
  const { view } = props;
  const n = view.parameterCount;
  const { ids } = view;
  return (
    <aside className="card exports">
      <h2>Ihre Dateien</h2>
      <p className="hint">Immer passend zu Ihrer Auswahl.</p>

      <Item title="Revit-Parameter" file=".txt" what={n ? `${n} gemeinsam genutzte Parameter (Shared Parameters)` : "Die Auswahl braucht keine eigenen Parameter."}>
        {view.revitParameters ? (
          <button className="primary" onClick={() => download("revit-shared-parameters.txt", view.revitParameters!, "application/octet-stream")}>
            Herunterladen
          </button>
        ) : null}
        {view.revitPropertySets ? (
          <>
            <small>Für Eigenschaftensätze, die nicht zum IFC-Standard gehören, braucht der IFC-Export zusätzlich:</small>
            <button onClick={() => download("revit-property-sets.txt", view.revitPropertySets!, "text/plain")}>Eigenschaftensätze für den Export</button>
          </>
        ) : null}
        {n ? (
          <details>
            <summary>So kommen sie nach Revit</summary>
            <ol>
              <li>Verwalten → Gemeinsam genutzte Parameter → Durchsuchen: die Datei wählen.</li>
              <li>Verwalten → Projektparameter → Neu → Gemeinsam genutzter Parameter: Parameter wählen, Kategorien ankreuzen.</li>
              <li>Werte ausfüllen, als IFC exportieren (mit den allgemeinen IFC-Eigenschaftensätzen).</li>
              {view.revitPropertySets ? <li>Im IFC-Export die zweite Datei als benutzerdefinierte Eigenschaftensätze angeben.</li> : null}
            </ol>
          </details>
        ) : null}
      </Item>

      <Item title="Excel" file=".xlsx" what="Alle Anforderungen als Tabelle, zum Lesen und Abstimmen">
        <button className="primary" onClick={() => download("anforderungen.xlsx", view.excel, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}>
          Herunterladen
        </button>
      </Item>

      <Item title="IDS" file=".ids" what="Der offene Standard für andere Prüfwerkzeuge">
        <div className="row">
          <button className="primary" disabled={!("xml" in ids)} onClick={() => "xml" in ids && download("anforderungen.ids", ids.xml, "application/xml")}>
            Herunterladen
          </button>
          <select aria-label="IFC-Version der IDS" value={props.schema} onChange={(e) => props.onSchema(e.target.value as IfcSchema)}>
            <option value="IFC2X3">IFC2X3</option>
            <option value="IFC4">IFC4</option>
            <option value="IFC4X3_ADD2">IFC4X3</option>
          </select>
        </div>
        {"error" in ids ? <small className="error">{ids.error}</small> : null}
        {"xml" in ids && ids.notCarried.length ? (
          <details>
            <summary>{ids.notCarried.length === 1 ? "Eine Angabe fehlt" : `${ids.notCarried.length} Angaben fehlen`} in der IDS</summary>
            <ul>
              {ids.notCarried.map((c, i) => (
                <li key={i}>
                  <code>{c.rule}</code>: {c.what}
                </li>
              ))}
            </ul>
            <small>IDS kann sie nicht ausdrücken; Bimlint prüft sie trotzdem.</small>
          </details>
        ) : null}
      </Item>

      {props.yaml !== null ? (
        <Item title="Anforderungen speichern" file="bimlint.yaml" what="Zum Weiterarbeiten: hier wieder öffnen oder mit npx bimlint verwenden">
          <button onClick={() => download("bimlint.yaml", props.yaml!, "application/yaml")}>Herunterladen</button>
        </Item>
      ) : null}
    </aside>
  );
}

function Item({ title, file, what, children }: { title: string; file: string; what: string; children: ReactNode }) {
  return (
    <section className="export">
      <h3>
        {title} <code>{file}</code>
      </h3>
      <p>{what}</p>
      {children}
    </section>
  );
}
