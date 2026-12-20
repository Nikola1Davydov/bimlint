// The browser entry: the same results from files in memory, and no Node modules in its imports.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { check, ConfigError, fingerprint, MemoryFs, sha256Hex } from "../src/browser.js";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..", "..", "..");

/** The text files under the given folders of the repository, as a MemoryFs under /repo. */
function memoryRepo(...folders: string[]): MemoryFs {
  const fs = new MemoryFs();
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(ya?ml|json)$/.test(name)) fs.write("/repo/" + relative(repo, path).replace(/\\/g, "/"), readFileSync(path, "utf8"));
    }
  };
  for (const folder of folders) walk(join(repo, folder));
  return fs;
}

test("sha256Hex matches node:crypto", () => {
  const inputs = ["", "a", "abc", "Türöffnungsbreite ✓ 𝔘", "x".repeat(55), "x".repeat(56), "x".repeat(64), "y".repeat(1000)];
  for (let i = 0; i < 200; i++) inputs.push(`bund/rule-${i}\n${"0".repeat(i % 23)}GUID${i}\n${i % 3 ? "Pset.Prop" : ""}`);
  for (const text of inputs) {
    assert.equal(sha256Hex(text), createHash("sha256").update(text, "utf8").digest("hex"), JSON.stringify(text));
  }
});

test("fingerprints stay what 0.1 wrote", () => {
  const expected = createHash("sha256").update("bund/door-clear-width\n0Kl9Mn0Op1Qr2St3Uv4Wx5\nPset.Width", "utf8").digest("hex").slice(0, 16);
  assert.equal(fingerprint("bund/door-clear-width", "0Kl9Mn0Op1Qr2St3Uv4Wx5", "Pset.Width"), expected);
});

for (const name of ["getting-started", "bundesbau"]) {
  test(`examples/${name}: files in memory give the expected report`, () => {
    const fs = memoryRepo("examples");
    const dir = `/repo/examples/${name}`;
    const { report } = check({ config: `${dir}/bimlint.yaml`, snapshot: `${dir}/model.snapshot.json`, today: "2026-12-17", fs });
    const expected = JSON.parse(readFileSync(join(repo, "examples", name, "expected.report.json"), "utf8"));
    assert.deepEqual(report, expected);
  });
}

test("without files the browser entry says what is missing", () => {
  assert.throws(() => check({ config: "bimlint.yaml", snapshot: "model.snapshot.json" }), ConfigError);
});

test("MemoryFs: paths, folders and listing", () => {
  const fs = new MemoryFs({ "p/bimlint.yaml": "a", "p/profiles/x/profile.yaml": "b", "/p/req/a.requirements.yaml": "c" });
  assert.equal(fs.readText("/p/bimlint.yaml"), "a");
  assert.equal(fs.resolve("/p/profiles", "../req/./a.requirements.yaml"), "/p/req/a.requirements.yaml");
  assert.equal(fs.resolve("/p", "/q"), "/q");
  assert.ok(fs.isDirectory("/p/profiles/x"));
  assert.ok(!fs.isDirectory("/p/bimlint.yaml"));
  assert.deepEqual(fs.list("/p"), ["bimlint.yaml", "profiles", "req"]);
  assert.equal(fs.dirname("/p/bimlint.yaml"), "/p");
  assert.equal(fs.dirname("/p"), "/");
  assert.throws(() => fs.readText("/p/none.yaml"));
});

test("the browser entry imports no Node module", () => {
  const src = join(here, "..", "src");
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const text = readFileSync(file, "utf8");
    for (const [, spec] of text.matchAll(/(?:import|export)\s[^"']*?from\s+["']([^"']+)["']/g)) {
      assert.ok(!spec!.startsWith("node:"), `${relative(src, file)} imports ${spec}`);
      if (spec!.startsWith(".") && spec!.endsWith(".js")) visit(join(dirname(file), spec!));
    }
  };
  visit(join(src, "browser.js"));
  assert.ok(seen.size > 5);
  assert.ok(!seen.has(join(src, "node-fs.js")));
});
