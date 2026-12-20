// The agent skills that ship with the command line (skills/ of the repository): listing them and
// installing them into an agent's skill folder (Claude Code: ~/.claude/skills).

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** A file in every installed skill folder: it marks the folder as Bimlint's, so a reinstall may replace it. */
export const MARKER = ".bimlint-skill";

/** Files of the repository's skills that agents do not need. */
const LEFT_OUT = new Set(["evals", "tests", "__pycache__"]);

export interface Skill {
  name: string;
  description: string;
  path: string;
}

/** The skills folder: inside the package when installed from npm, the repository's in a checkout. */
export function skillsSource(): string | undefined {
  const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "../.."); // dist/src -> package root
  const candidates = [join(pkg, "skills")];
  const root = resolve(pkg, "../..");
  try {
    if (JSON.parse(readFileSync(join(root, "package.json"), "utf8")).name === "bimlint-workspace") candidates.unshift(join(root, "skills"));
  } catch {
    // not a checkout of the repository
  }
  return candidates.find((c) => existsSync(c));
}

/** The skills of a folder: every subfolder with a SKILL.md, name and description from its front matter. */
export function listSkills(source: string): Skill[] {
  const skills: Skill[] = [];
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const file = join(source, entry.name, "SKILL.md");
    if (!entry.isDirectory() || !existsSync(file)) continue;
    const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, "utf8"))?.[1] ?? "";
    const name = /^name:\s*(.+)$/m.exec(front)?.[1]?.trim() ?? entry.name;
    skills.push({ name, description: frontValue(front, "description"), path: join(source, entry.name) });
  }
  return skills.sort((a, b) => a.name.localeCompare(b.name));
}

/** A value of YAML front matter: on its line, or a folded block (`>`, `|`) of the indented lines below. */
function frontValue(front: string, key: string): string {
  const lines = front.split(/\r?\n/);
  const i = lines.findIndex((l) => l.startsWith(`${key}:`));
  if (i < 0) return "";
  const own = lines[i]!.slice(key.length + 1).trim();
  if (own && !/^[>|]-?$/.test(own)) return own;
  const block: string[] = [];
  for (const line of lines.slice(i + 1)) {
    if (!/^\s/.test(line)) break;
    block.push(line.trim());
  }
  return block.join(" ").replace(/\s+/g, " ").trim();
}

/** Where `skills install` puts the skills: --dir, --project (./.claude/skills) or ~/.claude/skills. */
export function skillsTarget(options: { dir?: string; project?: boolean }): string {
  if (options.dir) return resolve(options.dir);
  return options.project ? resolve(".claude", "skills") : join(homedir(), ".claude", "skills");
}

export interface InstallResult {
  installed: string[];
  skipped: string[];
}

/**
 * Copies every skill into `target/<name>`. A folder that is already there is replaced only if a
 * previous install made it (it has the marker), or with `force`: never someone's own skill.
 */
export function installSkills(skills: Skill[], target: string, version: string, force = false): InstallResult {
  const result: InstallResult = { installed: [], skipped: [] };
  mkdirSync(target, { recursive: true });
  for (const s of skills) {
    const dest = join(target, s.name);
    if (existsSync(dest) && !existsSync(join(dest, MARKER)) && !force) {
      result.skipped.push(s.name);
      continue;
    }
    rmSync(dest, { recursive: true, force: true });
    cpSync(s.path, dest, { recursive: true, filter: (src) => !LEFT_OUT.has(basename(src)) });
    writeFileSync(join(dest, MARKER), `Installed by bimlint ${version}. Delete this file to keep the folder on the next install.\n`);
    result.installed.push(s.name);
  }
  return result;
}
