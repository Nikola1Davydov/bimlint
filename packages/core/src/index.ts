// @bimlint/core in Node: the engine, reading projects from the disk unless options.fs says otherwise.

import { setDefaultFs } from "./fs.js";
import { nodeFs } from "./node-fs.js";

setDefaultFs(nodeFs);

export * from "./engine.js";
export { nodeFs } from "./node-fs.js";
