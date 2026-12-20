// The disk as a ProjectFs (Node only).

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";
import type { ProjectFs } from "./fs.js";

export const nodeFs: ProjectFs = {
  readText: (path) => readFileSync(path, "utf8"),
  exists: (path) => existsSync(path),
  isDirectory: (path) => existsSync(path) && statSync(path).isDirectory(),
  list: (dir) => readdirSync(dir),
  resolve: (...parts) => resolve(...parts),
  dirname: (path) => dirname(path),
  join: (...parts) => join(...parts),
  isAbsolute: (path) => isAbsolute(path),
  sep,
};
