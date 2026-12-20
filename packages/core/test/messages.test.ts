// Messages and warnings in German; the language changes the words, never the problems or fingerprints.

import assert from "node:assert/strict";
import { test } from "node:test";
import { run } from "./helpers.js";

const REQUIREMENTS = `  - id: walls
    title: t
    for: { class: IfcWall }
    require:
      P.Missing: null
      P.Empty: null
      P.Forbidden: { prohibited: true }
      P.Bool: { dataType: IfcBoolean }
      P.Equals: { equals: F90 }
      P.In: { in: [F30, F60] }
      P.Pattern: { pattern: "REI[0-9]+" }
      P.Number: { min: 1 }
      P.Short: { minLength: 3 }
      P.Long: { maxLength: 2 }
      P.Unique: { unique: true }
      classification: { system: DIN 276 }
      material: null
      partOf: { class: IfcBuildingStorey }
  - id: doors
    title: t
    for: { class: IfcDoor }
    require:
      "@OverallWidth": { min: 0.9 m }
      classification: { system: DIN 276, code: { pattern: "3[0-9]{2}" } }
  - id: proxies
    title: t
    for: { class: IfcBuildingElementProxy }
    prohibited: true
  - id: later
    title: t
    when: { phase: { from: LPH3 } }
    for: { class: IfcWall }
    prohibited: true
  - id: columns
    title: t
    for: { class: IfcColumnFoo }
    prohibited: true
`;

const ELEMENTS = [
  {
    id: "w1",
    class: "IfcWall",
    properties: { "P.Empty": "", "P.Forbidden": "x", "P.Bool": "ja", "P.Equals": "F30", "P.In": "F90", "P.Pattern": "F30", "P.Number": "viel", "P.Short": "ab", "P.Long": "abc", "P.Unique": "A" },
  },
  { id: "w2", class: "IfcWall", properties: { "P.Unique": "A" }, partOf: [{ id: "nowhere", relation: "contained" }] },
  { id: "d1", class: "IfcDoor", attributes: { OverallWidth: { value: 0.885, unit: "m" } }, classifications: [{ system: "DIN 276", code: "999" }] },
  { id: "p1", class: "IfcBuildingElementProxy" },
] as never[];

const messagesOf = (language: "en" | "de") => {
  const r = run(REQUIREMENTS, ELEMENTS, { language, config: "context: { discipline: ARC }" });
  return { r, byKey: new Map(r.report.diagnostics.map((d) => [`${d.element.id} ${d.subject}`, d.message])) };
};

test("diagnostics in German", () => {
  const { byKey } = messagesOf("de");
  const expected: Record<string, string> = {
    "w1 P.Missing": "P.Missing fehlt.",
    "w1 P.Empty": "P.Empty ist leer.",
    "w1 P.Forbidden": "P.Forbidden darf nicht vorhanden sein.",
    "w1 P.Bool": "P.Bool hat den Datentyp string, erwartet ist IfcBoolean.",
    "w1 P.Equals": 'P.Equals ist "F30", erwartet ist F90.',
    "w1 P.In": 'P.In ist "F90", erwartet ist einer der Werte F30, F60.',
    "w1 P.Pattern": 'P.Pattern "F30" entspricht nicht dem Muster REI[0-9]+.',
    "w1 P.Number": 'P.Number "viel" ist keine Zahl.',
    "w1 P.Short": 'P.Short "ab" ist kürzer als 3 Zeichen.',
    "w1 P.Long": 'P.Long "abc" ist länger als 2 Zeichen.',
    "w1 P.Unique": 'P.Unique "A" wird auch von einem weiteren Element verwendet.',
    "w1 classification": "Klassifikation DIN 276 fehlt.",
    "w1 material": "Material fehlt.",
    "w1 partOf": "IfcWall ist keinem IfcBuildingStorey zugeordnet.",
    "d1 @OverallWidth": "@OverallWidth 0,885 m liegt unter dem Mindestwert 0,9 m.",
    'd1 classification': 'Code der Klassifikation DIN 276 "999" entspricht nicht dem Muster 3[0-9]{2}.',
    "p1 null": "Elemente der Klasse IfcBuildingElementProxy sind nicht zulässig.",
  };
  for (const [key, message] of Object.entries(expected)) assert.equal(byKey.get(key), message, key);
});

test("warnings in German", () => {
  const { r } = messagesOf("de");
  assert.deepEqual(r.warnings.sort(), [
    "Element w2 ist Teil von nowhere, das nicht im Modell ist",
    "IfcColumnFoo ist keine Klasse von IFC4; ausgewählt werden nur Elemente genau dieser Klasse",
    "der Kontext nennt keine Leistungsphase; Regeln mit einer Phasenbedingung werden übersprungen",
  ]);
});

test("the language changes only the messages", () => {
  const en = messagesOf("en").r;
  const de = messagesOf("de").r;
  const strip = (r: typeof en) => r.report.diagnostics.map(({ message: _, ...rest }) => rest);
  assert.deepEqual(strip(de), strip(en));
  assert.deepEqual(de.fingerprints, en.fingerprints);
  assert.equal(en.report.diagnostics.find((d) => d.subject === "P.Missing")!.message, "P.Missing is missing.");
  assert.equal(messagesOf("en").byKey.get("d1 @OverallWidth"), "@OverallWidth 0.885 m is below the minimum 0.9 m.");
});

test("a requirement's own message is kept in every language", () => {
  const r = run(`  - id: x\n    title: t\n    message: Bitte Brandschutz eintragen.\n    for: { class: IfcWall }\n    require:\n      P.X: null\n`, [ELEMENTS[0]!], { language: "de" });
  assert.equal(r.report.diagnostics[0]!.message, "Bitte Brandschutz eintragen.");
});

test("the console view in German", async () => {
  const { formatConsole } = await import("../src/index.js");
  const { r } = messagesOf("de");
  const text = formatConsole(r.report, "de");
  assert.match(text, /^Geprüft gegen die Projektanforderungen \(Disziplin ARC\)/);
  assert.match(text, /\[keine Elemente zu prüfen\]|\[\d+ von \d+\]/);
  assert.match(text, /\nBefunde:\n/);
  assert.match(text, /    Fehler  IfcWall \(w1\): P\.Missing fehlt\./);
  assert.match(text, /\d+ Fehler, \d+ Warnungen, \d+ Hinweise, \d+ unterdrückt; \d+ Regeln angewandt, 1 übersprungen, 4 Elemente im Modell\.$/);
  assert.match(text, /nicht angewandt: andere Leistungsphase|nicht angewandt/);
});
