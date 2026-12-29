// An MCP server over stdin/stdout for AI apps that cannot run commands or edit files themselves
// (https://modelcontextprotocol.io): JSON-RPC, one message per line. It works on one bimlint.yaml,
// the one it was started with, and writes only that file and the folder of its exports.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import type { Readable } from "node:stream";
import { ConfigError, evaluate, loadProject, putRequirement, removeRequirement, TOOL } from "@bimlint/core";
import type { Language, Snapshot } from "@bimlint/core";
import { validateFile } from "./validate.js";

export interface Output {
  log(line: string): void;
  error(line: string): void;
}

export interface McpOptions {
  config: string;
  context: Record<string, string>;
  language: Language;
  /** The instructions of the skill edit-requirements. */
  guide: string;
  readModel(path: string): Promise<Snapshot>;
  exportFiles(folder: string, out: Output): number;
}

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

const INSTRUCTIONS =
  "Edits the BIM requirements of one project (bimlint.yaml) and checks IFC models against them. " +
  "Call get_guide once before the first change: it has the format and the rules. Read the requirements before you change them. " +
  "Changes go through put_requirement and remove_requirement, one requirement at a time; a change that is not valid is refused with the reason. " +
  "Never invent values the user or their document did not give: ask.";

interface Tool {
  name: string;
  title: string;
  description: string;
  inputSchema: { type: "object"; properties: Record<string, object>; required?: string[]; additionalProperties: false };
  annotations: { readOnlyHint: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint: false };
  run(args: Record<string, unknown>): string | Promise<string>;
}

/** What the agent can correct itself; it gets the text as the tool's result. */
class ToolError extends Error {}

export function mcpTools(o: McpOptions): Tool[] {
  const config = resolve(o.config);
  const read = () => {
    try {
      return readFileSync(config, "utf8");
    } catch {
      throw new ToolError(`${config} cannot be read. The user creates it with: npx bimlint init`);
    }
  };
  const none = { type: "object", properties: {}, additionalProperties: false } as const;
  const look = { readOnlyHint: true, openWorldHint: false } as const;

  /** Writes the file only if it is valid afterwards. */
  const save = (before: string, after: string): string => {
    const problems = (v: ReturnType<typeof validateFile>, severity: string) => v.problems.filter((p) => p.severity === severity).map((p) => p.text);
    const old = new Set(problems(validateFile(config, o.context), "error"));
    writeFileSync(config, after);
    let result;
    try {
      result = validateFile(config, o.context);
    } catch (e) {
      writeFileSync(config, before);
      throw e;
    }
    // A file that was broken before may be repaired step by step; new errors are refused.
    const fresh = problems(result, "error").filter((p) => !old.has(p));
    if (fresh.length) {
      writeFileSync(config, before);
      throw new ToolError(`Not saved, the file is unchanged:\n${fresh.join("\n")}`);
    }
    const left = result.problems.map((p) => `${p.severity}: ${p.text}`);
    return left.length ? `\n${left.join("\n")}` : "";
  };

  return [
    {
      name: "get_guide",
      title: "How to write requirements",
      description: "The format of the requirements with examples, and the rules for changing them. Read it once before the first change.",
      inputSchema: none,
      annotations: look,
      run: () => o.guide,
    },
    {
      name: "read_requirements",
      title: "Read the requirements",
      description: "The project's bimlint.yaml as text, and the ids of all rules, including those from profiles it extends (which cannot be changed here).",
      inputSchema: none,
      annotations: look,
      run: () => {
        const text = read();
        let rules = "";
        try {
          rules = loadProject(config, { context: o.context }).rules.map((r) => `- ${r.id}: ${r.requirement.title}`).join("\n");
        } catch (e) {
          if (!(e instanceof ConfigError)) throw e;
          rules = `The file is not valid:\n${e.problems.join("\n")}`;
        }
        return `${config}\n\n\`\`\`yaml\n${text}\n\`\`\`\n\nRules:\n${rules || "none"}`;
      },
    },
    {
      name: "validate_requirements",
      title: "Validate the requirements",
      description: "Checks bimlint.yaml itself, without a model: errors with their line, and warnings such as an unknown IFC class.",
      inputSchema: none,
      annotations: look,
      run: () => {
        read();
        const v = validateFile(config, o.context);
        return JSON.stringify({ ...v, problems: v.problems.map((p) => `${p.severity}: ${p.text}`) }, null, 2);
      },
    },
    {
      name: "put_requirement",
      title: "Add or change a requirement",
      description:
        "Adds a requirement to bimlint.yaml, or replaces the one with the same id: pass the whole requirement, not only what changes. The rest of the file stays as it is. Refused when the result is not valid.",
      inputSchema: {
        type: "object",
        properties: {
          requirement: {
            type: "object",
            description: "A requirement as in the guide: id, title, for (class, where), require or prohibited, and optionally severity, when, source, description, message",
            properties: { id: { type: "string", description: "lowercase words with hyphens, without the prefix local/" }, title: { type: "string" }, for: { type: "object" }, require: { type: "object" } },
            required: ["id", "title", "for"],
            additionalProperties: true,
          },
        },
        required: ["requirement"],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
      run: ({ requirement }) => {
        if (!requirement || typeof requirement !== "object" || typeof (requirement as { id?: unknown }).id !== "string") {
          throw new ToolError("requirement must be an object with an id");
        }
        const r = requirement as { id: string };
        const before = read();
        return `Saved ${r.id}.${save(before, putRequirement(before, r as { id: string } & Record<string, unknown>))}`;
      },
    },
    {
      name: "remove_requirement",
      title: "Remove a requirement",
      description: "Removes one requirement from bimlint.yaml. Only when the user asked for it.",
      inputSchema: { type: "object", properties: { id: { type: "string", description: "its id, without the prefix local/" } }, required: ["id"], additionalProperties: false },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
      run: ({ id }) => {
        const before = read();
        const after = removeRequirement(before, String(id).replace(/^local\//, ""));
        if (after === undefined) throw new ToolError(`bimlint.yaml has no requirement ${String(id)}; those of profiles cannot be removed here`);
        return `Removed ${String(id)}.${save(before, after)}`;
      },
    },
    {
      name: "export_requirements",
      title: "Export for others",
      description: "Writes the requirements as Excel, IDS 1.0 and Revit shared parameters into the folder bimlint-export beside bimlint.yaml.",
      inputSchema: none,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      run: () => {
        read();
        const lines: string[] = [];
        const add = (line: string) => void lines.push(line);
        o.exportFiles(join(dirname(config), "bimlint-export"), { log: add, error: add });
        return lines.join("\n");
      },
    },
    {
      name: "check_model",
      title: "Check a model",
      description: "Checks an IFC file on this computer against the requirements: the numbers per rule and the first problems.",
      inputSchema: {
        type: "object",
        properties: {
          path: { type: "string", description: "the .ifc file, absolute or relative to the folder of bimlint.yaml" },
          rule: { type: "string", description: "only the problems of this rule id" },
          limit: { type: "integer", minimum: 0, maximum: 500, description: "how many problems to list (default 30)" },
        },
        required: ["path"],
        additionalProperties: false,
      },
      annotations: look,
      run: async ({ path, rule, limit }) => {
        if (typeof path !== "string" || !/\.(ifc|snapshot\.json)$/i.test(path)) throw new ToolError("path must be an .ifc file or a .snapshot.json");
        const project = loadProject(config, { context: o.context });
        const { report, warnings } = evaluate(project, await o.readModel(resolve(dirname(config), path)), { language: o.language });
        const all = report.diagnostics.filter((d) => rule === undefined || d.rule === rule);
        const listed = all.slice(0, typeof limit === "number" ? limit : 30);
        return JSON.stringify(
          {
            summary: report.summary,
            warnings,
            rules: (report.rules ?? []).map((r) => ({ id: r.id, title: r.title, applied: r.applied, ...(r.applied ? { severity: r.severity, checked: r.checked, failed: r.failed } : { reason: r.reason }) })),
            problems: listed.map((d) => ({ rule: d.rule, severity: d.severity, element: `${d.element.class} ${d.element.name ?? ""} (${d.element.id})`, message: d.message })),
            notListed: all.length - listed.length,
          },
          null,
          2,
        );
      },
    },
  ];
}

/** Answers messages until the input ends. */
export async function serveMcp(input: Readable, send: (line: string) => void, options: McpOptions): Promise<void> {
  const tools = mcpTools(options);
  const reply = (id: unknown, body: object) => send(JSON.stringify({ jsonrpc: "2.0", id, ...body }));
  // One message after the other: two changes of the file never cross.
  for await (const line of createInterface({ input, crlfDelay: Infinity })) {
    if (!line.trim()) continue;
    let m: { id?: string | number | null; method?: string; params?: Record<string, unknown> };
    try {
      m = JSON.parse(line);
      if (!m || typeof m !== "object" || Array.isArray(m)) throw new Error("not an object");
    } catch {
      reply(null, { error: { code: -32700, message: "Parse error" } });
      continue;
    }
    // Notifications, and answers to requests this server never sends, need no reply.
    if (m.id === undefined || m.id === null || typeof m.method !== "string") continue;
    if (m.method === "initialize") {
      const asked = String(m.params?.["protocolVersion"]);
      reply(m.id, {
        result: {
          protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
          capabilities: { tools: {} },
          serverInfo: { name: "bimlint", version: TOOL.version },
          instructions: INSTRUCTIONS,
        },
      });
    } else if (m.method === "ping") reply(m.id, { result: {} });
    else if (m.method === "tools/list") reply(m.id, { result: { tools: tools.map(({ run: _, ...tool }) => tool) } });
    else if (m.method === "tools/call") {
      const tool = tools.find((t) => t.name === m.params?.["name"]);
      if (!tool) {
        reply(m.id, { error: { code: -32602, message: `Unknown tool: ${String(m.params?.["name"])}` } });
        continue;
      }
      try {
        const text = await tool.run((m.params?.["arguments"] as Record<string, unknown>) ?? {});
        reply(m.id, { result: { content: [{ type: "text", text }] } });
      } catch (e) {
        reply(m.id, { result: { content: [{ type: "text", text: (e as Error).message }], isError: true } });
      }
    } else reply(m.id, { error: { code: -32601, message: `Method not found: ${m.method}` } });
  }
}
