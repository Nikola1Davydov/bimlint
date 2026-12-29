// AGENTS.md beside bimlint.yaml: the instructions of the skill edit-requirements, in the file AI
// agents read by themselves in a folder. CLAUDE.md points to it, for Claude Code.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { TOOL } from "@bimlint/core";
import { listSkills, skillsSource } from "./skills.js";

/** The first line of the files written here: only such a file is ever replaced. */
const MARK = "<!-- Written by bimlint";

/** How to work with the requirements: one text for the skill, AGENTS.md, the MCP server and chats. */
export function instructions(): string {
  const source = skillsSource();
  const skill = source && listSkills(source).find((s) => s.name === "edit-requirements");
  if (!skill) throw new Error("the skill edit-requirements is missing in this installation of bimlint");
  return readFileSync(join(skill.path, "SKILL.md"), "utf8").replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "").trim() + "\n";
}

/** Writes both files; false when one belongs to somebody else and was left alone. */
export function writeInstructions(folder: string, force = false): boolean {
  const mark = `${MARK} ${TOOL.version}. Refresh it with: npx bimlint agents. Delete this line to keep your own version. -->\n`;
  let all = true;
  const write = (name: string, text: string, hint: string) => {
    const path = join(folder, name);
    if (existsSync(path) && !readFileSync(path, "utf8").startsWith(MARK) && !force) {
      console.error(`${path} exists and is yours: left as it is. ${hint}`);
      all = false;
      return;
    }
    writeFileSync(path, mark + text);
    console.log(`wrote ${path}`);
  };
  write("AGENTS.md", instructions(), "The instructions for agents: npx bimlint skills show edit-requirements");
  write("CLAUDE.md", "@AGENTS.md\n", "Claude Code reads AGENTS.md if it has the line: @AGENTS.md");
  return all;
}
