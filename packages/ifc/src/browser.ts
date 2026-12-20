// @bimlint/ifc in a browser: IFC content (bytes of a dropped file) to a Bimlint snapshot.
// Serve web-ifc.wasm and call configureWebIfc({ wasmPath, singleThread: true }) first.

export { configureWebIfc, readIfc } from "./read.js";
export type { ReadOptions, WebIfcOptions } from "./read.js";
