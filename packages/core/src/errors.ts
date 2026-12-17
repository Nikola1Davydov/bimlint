/** A problem with the configuration, a profile or a document: the check cannot run (exit code 2). */
export class ConfigError extends Error {
  readonly problems: string[];

  constructor(problems: string[] | string) {
    const list = Array.isArray(problems) ? problems : [problems];
    super(list.join("\n"));
    this.name = "ConfigError";
    this.problems = list;
  }
}
