// The files a project is read from. The engine reaches files only through ProjectFs, so it runs
// on a disk (Node, registered by the package entry) and in a browser (MemoryFs: dropped files,
// bundled profiles).

import { ConfigError } from "./errors.js";

export interface ProjectFs {
  /** The text of a file; throws when it cannot be read. */
  readText(path: string): string;
  exists(path: string): boolean;
  isDirectory(path: string): boolean;
  /** The names of the entries of a folder. */
  list(dir: string): string[];
  resolve(...parts: string[]): string;
  dirname(path: string): string;
  join(...parts: string[]): string;
  isAbsolute(path: string): boolean;
  /** The separator of absolute paths ("/" or "\"). */
  sep: string;
}

let defaultFs: ProjectFs | undefined;

/** Sets the file system used when an option gives none (the Node entry sets the disk). */
export function setDefaultFs(fs: ProjectFs): void {
  defaultFs = fs;
}

export function projectFs(fs: ProjectFs | undefined): ProjectFs {
  const chosen = fs ?? defaultFs;
  if (!chosen) throw new ConfigError("no file system: pass the files of the project (options.fs, e.g. a MemoryFs)");
  return chosen;
}

// POSIX paths without a working directory: relative paths start at "/".
function normalize(path: string): string {
  const out: string[] = [];
  for (const part of path.replace(/\\/g, "/").split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return "/" + out.join("/");
}

/** Files held in memory, under POSIX paths. Folders are the paths the files lie in. */
export class MemoryFs implements ProjectFs {
  readonly sep = "/";
  private readonly files = new Map<string, string>();
  private readonly dirs = new Set<string>(["/"]);

  /** `files`: path -> text; a relative path lies under "/". */
  constructor(files: Record<string, string> = {}) {
    for (const [path, text] of Object.entries(files)) this.write(path, text);
  }

  write(path: string, text: string): void {
    const file = normalize(path);
    this.files.set(file, text);
    for (let dir = this.dirname(file); !this.dirs.has(dir); dir = this.dirname(dir)) this.dirs.add(dir);
  }

  readText(path: string): string {
    const text = this.files.get(normalize(path));
    if (text === undefined) throw new Error(`${path}: no such file`);
    return text;
  }

  exists(path: string): boolean {
    const p = normalize(path);
    return this.files.has(p) || this.dirs.has(p);
  }

  isDirectory(path: string): boolean {
    return this.dirs.has(normalize(path));
  }

  list(dir: string): string[] {
    const d = normalize(dir);
    const prefix = d === "/" ? "/" : d + "/";
    const names = new Set<string>();
    for (const p of [...this.files.keys(), ...this.dirs]) {
      if (p !== d && p.startsWith(prefix)) names.add(p.slice(prefix.length).split("/")[0]!);
    }
    return [...names].sort();
  }

  resolve(...parts: string[]): string {
    let path = "";
    for (const part of parts) path = this.isAbsolute(part) ? part : `${path}/${part}`;
    return normalize(path);
  }

  dirname(path: string): string {
    const p = normalize(path);
    return p === "/" ? "/" : p.slice(0, p.lastIndexOf("/")) || "/";
  }

  join(...parts: string[]): string {
    return normalize(parts.join("/"));
  }

  isAbsolute(path: string): boolean {
    return path.startsWith("/") || path.startsWith("\\");
  }
}
