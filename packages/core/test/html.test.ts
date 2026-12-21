// The HTML view: everything of the report is on the page, nothing of a profile is markup.

import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { check, formatHtml } from "../src/index.js";
import { run } from "./helpers.js";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const example = join(repo, "examples", "getting-started");
const result = check({ config: join(example, "bimlint.yaml"), snapshot: join(example, "model.snapshot.json"), today: "2026-12-17" });

test("every finding, rule and accepted problem is on the page", () => {
  const html = formatHtml(result.report, { language: "de", date: "2026-12-21", warnings: result.warnings });
  const { report } = result;
  for (const d of report.diagnostics) assert.ok(html.includes(d.element.id), d.element.id);
  for (const r of report.rules ?? []) assert.ok(html.includes(`<code>${r.id}</code>`), r.id);
  const findingRows = html.split('<tr><td><span class="sev').length - 1;
  assert.equal(findingRows, report.diagnostics.length);
  assert.ok((report.suppressed ?? []).length > 0, "the example has an exception");
  assert.match(html, /<h2>Akzeptierte Probleme<\/h2>/);
  assert.match(html, /Ausnahme: /);
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Geprüft am<\/th><td>2026-12-21/);
  const s = report.summary;
  assert.match(html, new RegExp(`${s.elementsPassed} von ${s.elementsChecked} geprüften Elementen erfüllen alle Anforderungen`));
  assert.match(html, /Was dieser Bericht aussagt/);
});

test("the page is the same for the same report, and has no date unless given", () => {
  assert.equal(formatHtml(result.report), formatHtml(result.report));
  assert.doesNotMatch(formatHtml(result.report), /Checked on/);
  assert.match(formatHtml(result.report), /<html lang="en">/);
});

test("text from profiles and models is escaped; only web links are links", () => {
  const r = run(
    `  - id: x\n    title: "<script>alert(1)</script>"\n    source: { document: "Doc <b>", url: "javascript:alert(1)" }\n    for: { class: IfcWall }\n    require:\n      P.X: null\n`,
    [{ id: "w&1", class: "IfcWall", attributes: { Name: '"><img src=x onerror=alert(1)>' } }] as never[],
  );
  const html = formatHtml(r.report);
  assert.doesNotMatch(html, /<script>alert/);
  assert.doesNotMatch(html, /<img src=x/);
  assert.doesNotMatch(html, /href="javascript:/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /w&amp;1/);
  // The page's own script is the only one.
  assert.equal(html.split("<script>").length - 1, 1);
});

test("rules that checked nothing or were skipped are not shown as met", () => {
  const r = run(
    `  - id: none\n    title: t\n    for: { class: IfcDoor }\n    prohibited: true\n  - id: later\n    title: t\n    when: { phase: { from: LPH5 } }\n    for: { class: IfcWall }\n    prohibited: true\n`,
    [{ id: "w1", class: "IfcWall" }] as never[],
    { config: "context: { phase: LPH3 }", language: "de" },
  );
  const html = formatHtml(r.report, { language: "de" });
  assert.match(html, /keine Elemente zu prüfen/);
  assert.match(html, /nicht angewandt: andere Leistungsphase/);
  assert.doesNotMatch(html, /100 %/);
});
