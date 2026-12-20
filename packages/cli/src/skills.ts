// The agent skills that ship with the command line (skills/ of the repository), in the open Agent
// Skills format (SKILL.md): listing them, installing them into an agent's skill folder, and bundling
// one into a single Markdown document for assistants that do not read skill folders.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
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

/**
 * Skill folders by agent. `agents` is the shared folder of the Agent Skills convention, read by
 * Codex, Cursor, Gemini CLI and GitHub Copilot among others; Claude Code reads its own.
 */
export const AGENTS: Record<string, { label: string; folder: string }> = {
  agents: { label: "agents that read .agents/skills (Codex, Cursor, Gemini CLI, GitHub Copilot, …)", folder: ".agents" },
  claude: { label: "Claude Code", folder: ".claude" },
};

/** Where `skills install` puts the skills: --dir, or the agent's folder in the project or the home folder. */
export function skillsTarget(options: { dir?: string; project?: boolean; agent?: string }): string {
  if (options.dir) return resolve(options.dir);
  const agent = AGENTS[options.agent ?? "agents"];
  if (!agent) throw new Error(`unknown agent ${options.agent}: ${Object.keys(AGENTS).join(", ")}, or --dir <folder>`);
  return options.project ? resolve(agent.folder, "skills") : join(homedir(), agent.folder, "skills");
}

/** Text files of a folder, recursively, as paths relative to it, sorted; left-out folders skipped. */
function files(root: string, sub = ""): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(join(root, sub), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const rel = sub ? `${sub}/${entry.name}` : entry.name;
    if (LEFT_OUT.has(entry.name) || entry.name.startsWith(".")) continue;
    if (entry.isDirectory()) out.push(...files(root, rel));
    else if (statSync(join(root, rel)).size < 512 * 1024) out.push(rel);
  }
  return out;
}

/** Markdown headings one or more levels down, outside code fences. */
function demote(markdown: string, levels: number): string {
  let fence = false;
  return markdown
    .split(/\r?\n/)
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) fence = !fence;
      return !fence && /^#{1,6}\s/.test(line) ? "#".repeat(levels) + line : line;
    })
    .join("\n");
}

/**
 * One skill as a single Markdown document: the instructions, then every reference file and script,
 * for assistants that do not read skill folders (a chat, a local model, a system prompt).
 */
export function bundleSkill(skill: Skill, version: string): string {
  const text = readFileSync(join(skill.path, "SKILL.md"), "utf8").replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
  const extra = files(skill.path).filter((f) => f !== "SKILL.md");
  const parts = [
    `<!-- Bimlint skill "${skill.name}", bundled by bimlint ${version} (npx bimlint skills show ${skill.name}). -->`,
    "",
    `> **For the assistant.** These are instructions for a task with Bimlint (https://github.com/Nikola1Davydov/bimlint).`,
    `> ${skill.description}`,
    ">",
    "> If you cannot run commands, ask the user to run each command the instructions name and to paste",
    "> the output. Files the instructions mention (`references/…`, `scripts/…`) follow below.",
    "",
    text.trim(),
  ];
  for (const f of extra) {
    const body = readFileSync(join(skill.path, f), "utf8").trim();
    parts.push("", "---", "", `# File: ${f}`, "");
    if (f.endsWith(".md")) parts.push(demote(body, 1));
    else parts.push("```" + (f.endsWith(".py") ? "python" : ""), body, "```");
  }
  return parts.join("\n") + "\n";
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
