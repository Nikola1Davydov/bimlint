/** Where a problem is, for editors and agents. */
export interface Problem {
  message: string;
  file?: string;
  /** 1-based line in `file`. */
  line?: number;
}

/** A problem with the configuration, a profile or a document: the check cannot run (exit code 2). */
export class ConfigError extends Error {
  /** One text per problem: "file:line: message". */
  readonly problems: string[];
  readonly details: Problem[];

  constructor(problems: string | (string | Problem)[]) {
    const details = (Array.isArray(problems) ? problems : [problems]).map((p) => (typeof p === "string" ? { message: p } : p));
    const list = details.map(formatProblem);
    super(list.join("\n"));
    this.name = "ConfigError";
    this.problems = list;
    this.details = details;
  }
}

export function formatProblem(p: Problem): string {
  return p.file ? `${p.file}${p.line ? `:${p.line}` : ""}: ${p.message}` : p.message;
}
