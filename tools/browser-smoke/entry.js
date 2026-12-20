// What a page of Bimlint does: read the bytes of an IFC file, check them against a project held in
// memory. The bundler picks the packages' browser entries.
import { check, MemoryFs } from "@bimlint/core";
import { configureWebIfc, readIfc } from "@bimlint/ifc";

window.runCheck = async (files, config, ifcBytes, today) => {
  configureWebIfc({ wasmPath: "./", singleThread: true });
  const snapshot = await readIfc(new Uint8Array(ifcBytes), { fileName: "model.ifc" });
  return check({ config, snapshot, today, fs: new MemoryFs(files) }).report;
};
