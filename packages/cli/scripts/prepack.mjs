// Before packing: the licence and the agent skills of the repository go into the package.
import { copyFileSync, cpSync, rmSync } from "node:fs";
import { basename } from "node:path";

const LEFT_OUT = new Set(["evals", "tests", "__pycache__"]);
copyFileSync("../../LICENSE", "LICENSE");
rmSync("skills", { recursive: true, force: true });
cpSync("../../skills", "skills", { recursive: true, filter: (src) => !LEFT_OUT.has(basename(src)) });
