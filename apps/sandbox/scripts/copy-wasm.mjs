// Copies web-ifc.wasm (single-threaded build) into public/, where the page serves it.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const ifc = createRequire(join(here, "..", "..", "..", "packages", "ifc", "package.json"));
// web-ifc exports no package.json: its folder is the one of its main script.
const from = join(dirname(ifc.resolve("web-ifc")), "web-ifc.wasm");
const to = join(here, "..", "public", "web-ifc.wasm");
mkdirSync(dirname(to), { recursive: true });
copyFileSync(from, to);
