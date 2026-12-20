// Bundles entry.js for the browser, serves it with web-ifc.wasm, opens it in Chromium and compares
// the report of examples/ifc with its expected report. CHROMIUM_PATH chooses another browser binary.

import { build } from "esbuild";
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..");
const site = mkdtempSync(join(tmpdir(), "bimlint-browser-"));

const result = await build({
  entryPoints: [join(here, "entry.js")],
  bundle: true,
  platform: "browser",
  format: "esm",
  minify: true,
  outfile: join(site, "app.js"),
  logLevel: "warning",
});
if (result.errors.length) process.exit(1);
// web-ifc exports no package.json: its folder is the one of its main script.
const ifcPackage = dirname(createRequire(join(repo, "packages", "ifc", "package.json")).resolve("web-ifc"));
copyFileSync(join(ifcPackage, "web-ifc.wasm"), join(site, "web-ifc.wasm"));
const bundled = readFileSync(join(site, "app.js"), "utf8");
for (const m of bundled.matchAll(/["'](node:[a-z_/]+)["']/g)) {
  console.error(`the bundle refers to ${m[1]}`);
  process.exitCode = 1;
}
console.log(`bundle: ${(statSync(join(site, "app.js")).size / 1e6).toFixed(1)} MB`);

const types = { ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm" };
const server = createServer((req, res) => {
  const name = req.url === "/" ? "index.html" : req.url.split("?")[0].slice(1);
  if (name === "index.html") {
    res.writeHead(200, { "content-type": types[".html"] });
    res.end('<!doctype html><meta charset="utf-8"><script type="module" src="app.js"></script>');
    return;
  }
  try {
    const body = readFileSync(join(site, name));
    res.writeHead(200, { "content-type": types[extname(name)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(0);

// Every YAML document of the examples, under /examples: the IFC example extends a profile of another.
const files = {};
const examples = join(repo, "examples");
for (const name of readdirSync(examples, { recursive: true })) {
  if (/\.ya?ml$/.test(name)) files[`/examples/${name.replace(/\\/g, "/")}`] = readFileSync(join(examples, name), "utf8");
}
const ifc = [...readFileSync(join(examples, "ifc", "model.ifc"))];
const expected = JSON.parse(readFileSync(join(examples, "ifc", "expected.report.json"), "utf8"));

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("page error:", e.message));
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.waitForFunction(() => typeof window.runCheck === "function");
  const report = await page.evaluate(
    ([f, b]) => window.runCheck(f, "/examples/ifc/bimlint.yaml", b, "2026-12-17"),
    [files, ifc],
  );
  if (JSON.stringify(report) === JSON.stringify(expected)) {
    console.log(`examples/ifc in Chromium: the expected report (${JSON.stringify(report.summary)})`);
  } else {
    console.error("examples/ifc in Chromium: the report differs from expected.report.json");
    console.error(JSON.stringify(report, null, 2).slice(0, 2000));
    process.exitCode = 1;
  }
} finally {
  await browser.close();
  server.close();
}
