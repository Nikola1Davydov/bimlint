// Copies the JSON Schemas of the repository into the package, so the published package carries them.
import { cpSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const from = join(here, "..", "..", "..", "schemas", "v0.1");
const to = join(here, "..", "schemas", "v0.1");
mkdirSync(to, { recursive: true });
cpSync(from, to, { recursive: true });
