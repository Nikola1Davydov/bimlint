// Reading an IFC file from the disk (Node only).

import { readFileSync } from "node:fs";
import { basename } from "node:path";
import type { Snapshot } from "@bimlint/core";
import { readIfc } from "./read.js";

/** Reads an IFC file into a snapshot. */
export async function readIfcFile(path: string): Promise<Snapshot> {
  return readIfc(new Uint8Array(readFileSync(path)), { fileName: basename(path) });
}
