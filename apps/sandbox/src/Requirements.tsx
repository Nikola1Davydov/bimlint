// The requirements, grouped by what they are for: which parameter, why, which values.

import { useState } from "react";
import { ELEMENTS, elementName, knownProperties, TYPES } from "./elements.ts";
import type { OwnParameter } from "./edit.ts";
import type { RequirementCard } from "./protocol.ts";

export function Requirements(props: {
  requirements: RequirementCard[];
  off: string[];
  added: OwnParameter[];
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const visible = props.requirements.filter((r) => r.applied || props.off.includes(r.id));
  const other = props.requirements.filter((r) => !visible.includes(r));
  const groups = new Map<string, RequirementCard[]>();
  for (const r of visible) {
    const key = r.classes.join(",");
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return (
    <>
      {[...groups.values()].map((list) => (
        <section className="group" key={list[0]!.classes.join(",")}>
          <h3>
            {list[0]!.classes.map(elementName).join(", ")} <code>{list[0]!.classes.join(", ")}</code>
          </h3>
          {list.map((r) => {
            const own = props.added.find((p) => `local/${p.id}` === r.id);
            return (
              <Requirement
                key={r.id}
                r={r}
                on={!props.off.includes(r.id)}
                onToggle={() => props.onToggle(r.id)}
                onRemove={own ? () => props.onRemove(own.id) : undefined}
              />
            );
          })}
        </section>
      ))}
      {visible.length === 0 ? <p className="hint">In dieser Phase und Disziplin gilt keine Anforderung.</p> : null}
      {other.length ? (
        <details className="other">
          <summary>{other.length} weitere gelten in dieser Phase oder Disziplin nicht</summary>
          <ul>
            {other.map((r) => (
              <li key={r.id}>
                {r.title}{" "}
                <span className="hint">{[r.phases, r.disciplines, r.severity === "off" ? "abgeschaltet" : ""].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}

function Requirement({ r, on, onToggle, onRemove }: { r: RequirementCard; on: boolean; onToggle: () => void; onRemove?: (() => void) | undefined }) {
  return (
    <article className={`req ${on ? "" : "off"}`}>
      <input type="checkbox" checked={on} onChange={onToggle} aria-label={`${r.title}: verwenden`} />
      <div>
        <p className="why">{r.title}</p>
        {on ? (
          <ul className="conditions">
            {r.where.map((c, i) => (
              <Condition key={`w${i}`} c={c} prefix="nur wenn" />
            ))}
            {r.conditions.map((c, i) => (
              <Condition key={i} c={c} />
            ))}
          </ul>
        ) : null}
        {r.source ? <small>Quelle: {r.source}</small> : null}
        {r.description ? (
          <details className="note">
            <summary>Erläuterung</summary>
            {r.description}
          </details>
        ) : null}
      </div>
      {onRemove ? (
        <button className="remove" onClick={onRemove}>
          Entfernen
        </button>
      ) : null}
    </article>
  );
}

function Condition({ c, prefix }: { c: RequirementCard["conditions"][number]; prefix?: string }) {
  const label = !c.name ? "" : c.key.startsWith("@") || !c.set ? c.name : `${c.set}.${c.name}`;
  return (
    <li>
      {prefix ? <span className="hint">{prefix} </span> : null}
      {label ? <code className={c.parameter ? "param" : "plain"}>{label}</code> : null}{" "}
      <span>{c.expected}</span>
      {c.parameter ? (
        <span className="type" title={c.parameter.typeGuessed ? "Die Anforderung nennt keinen Datentyp; bitte vor dem Laden in Revit prüfen" : undefined}>
          {c.parameter.type}
          {c.parameter.typeGuessed ? " ?" : ""}
        </span>
      ) : null}
    </li>
  );
}

/** Adds a parameter of the visitor's own. */
export function AddParameter({ onAdd }: { onAdd: (p: Omit<OwnParameter, "id">) => void }) {
  const [open, setOpen] = useState(false);
  const [cls, setCls] = useState("IfcDoor");
  const [property, setProperty] = useState("");
  const [title, setTitle] = useState("");
  const [dataType, setDataType] = useState("IfcLabel");
  const [values, setValues] = useState("");
  const known = knownProperties(cls);
  const typed = property.trim();
  // A plain name goes into a set of the project's own.
  const full = typed && !typed.includes(".") ? `Projekt.${typed}` : typed;
  const valid = /^[^.@\s][^.]*\.[^.]+$/.test(full);

  function choose(text: string) {
    setProperty(text);
    const k = known.find((k) => k.property === text);
    if (!k) return;
    setDataType(k.dataType);
    if (!title) setTitle(`${elementName(cls)}: ${k.meaning}`);
  }

  if (!open) {
    return (
      <button className="add" onClick={() => setOpen(true)}>
        + Eigenen Parameter hinzufügen
      </button>
    );
  }
  return (
    <form
      className="add-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        onAdd({
          class: cls,
          property: full,
          title: title.trim() || `${elementName(cls)}: ${full.slice(full.indexOf(".") + 1)}`,
          dataType,
          values: dataType === "IfcLabel" ? values.split(",").map((v) => v.trim()).filter(Boolean) : [],
        });
        setProperty("");
        setTitle("");
        setValues("");
        setOpen(false);
      }}
    >
      <label className="field">
        Für welche Elemente?
        <select value={cls} onChange={(e) => setCls(e.target.value)}>
          {Object.entries(ELEMENTS).map(([c, name]) => (
            <option key={c} value={c}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Welcher Parameter?
        <input list="known-properties" value={property} onChange={(e) => choose(e.target.value)} placeholder="auswählen oder eigener Name" autoFocus />
        <datalist id="known-properties">
          {known.map((k) => (
            <option key={k.property} value={k.property}>
              {k.meaning}
            </option>
          ))}
        </datalist>
      </label>
      <label className="field wide">
        Wofür wird er gebraucht?
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="z. B. Türen haben ein Wartungsintervall für den Betrieb" />
      </label>
      <label className="field">
        Typ
        <select value={dataType} onChange={(e) => setDataType(e.target.value)}>
          {TYPES.some(([t]) => t === dataType) ? null : <option value={dataType}>Text</option>}
          {TYPES.map(([t, name]) => (
            <option key={t} value={t}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {dataType === "IfcLabel" ? (
        <label className="field">
          Erlaubte Werte (optional)
          <input value={values} onChange={(e) => setValues(e.target.value)} placeholder="T30, T60, T90" />
        </label>
      ) : null}
      <p className="hint wide">
        {valid ? (
          <>
            Name in Revit und IFC: <code>{full}</code>
          </>
        ) : typed ? (
          "Bitte als Eigenschaftensatz.Eigenschaft schreiben, mit genau einem Punkt."
        ) : (
          "Ein Name ohne Punkt kommt in den Eigenschaftensatz „Projekt“."
        )}
      </p>
      <div className="wide actions">
        <button type="submit" className="primary" disabled={!valid}>
          Hinzufügen
        </button>
        <button type="button" onClick={() => setOpen(false)}>
          Abbrechen
        </button>
      </div>
    </form>
  );
}
