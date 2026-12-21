// Makes a large IFC file for load tests by repeating the data of an open model.
//
//   node tools/stress-ifc/make.mjs <source.ifc> <target.ifc> --size 1024   (MB, approximately)
//
// Every copy gets new entity numbers and new GlobalIds, so the elements are distinct. The copies
// share nothing: the file has one IfcProject per copy. Good for reading speed and memory, not a
// valid model: never use it for anything else.

import { createReadStream, createWriteStream, statSync } from "node:fs";
import { createInterface } from "node:readline";

const [source, target, ...rest] = process.argv.slice(2);
const sizeAt = rest.indexOf("--size");
const targetMb = sizeAt >= 0 ? Number(rest[sizeAt + 1]) : 1024;
if (!source || !target || !(targetMb > 0)) {
  console.error("usage: node make.mjs <source.ifc> <target.ifc> [--size <MB>]");
  process.exit(2);
}

const sourceMb = statSync(source).size / 1048576;
const copies = Math.max(1, Math.round(targetMb / sourceMb));

/** Header lines, data lines and the largest entity number of the source. */
async function read() {
  const header = [];
  const data = [];
  let inData = false;
  let maxId = 0;
  const lines = createInterface({ input: createReadStream(source, "latin1"), crlfDelay: Infinity });
  let pending = "";
  for await (const raw of lines) {
    if (!inData) {
      header.push(raw);
      if (raw.trim() === "DATA;") inData = true;
      continue;
    }
    if (raw.trim() === "ENDSEC;") break;
    pending += raw;
    // An entity ends with ";" outside a string; most files write one entity per line.
    if (!pending.trimEnd().endsWith(";")) {
      pending += "\n";
      continue;
    }
    const m = /^\s*#(\d+)\s*=/.exec(pending);
    if (m) maxId = Math.max(maxId, Number(m[1]));
    data.push(pending);
    pending = "";
  }
  return { header, data, maxId };
}

const B64 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";

/** The copy number in characters 1 to 3 of a GlobalId (the first stays 0 to 3). */
function guid(g, copy) {
  if (copy === 0) return g;
  const c = B64[(copy >> 12) & 63] + B64[(copy >> 6) & 63] + B64[copy & 63];
  return g[0] + c + g.slice(4);
}

const { header, data, maxId } = await read();
const out = createWriteStream(target, "latin1");
const write = (s) => (out.write(s) ? Promise.resolve() : new Promise((r) => out.once("drain", r)));
for (const h of header) await write(h + "\n");
for (let copy = 0; copy < copies; copy++) {
  const offset = maxId * copy;
  for (const line of data) {
    let l = copy ? line.replace(/#(\d+)/g, (_, n) => `#${Number(n) + offset}`) : line;
    // The GlobalId is the first attribute of every rooted entity.
    l = l.replace(/^(\s*#\d+\s*=\s*IFC\w+\(\s*')([0-9A-Za-z_$]{22})'/i, (_, head, g) => `${head}${guid(g, copy)}'`);
    await write(l + "\n");
  }
}
await write("ENDSEC;\nEND-ISO-10303-21;\n");
out.end();
await new Promise((r) => out.on("finish", r));
console.log(`${target}: ${copies} copies of ${source}, ${(statSync(target).size / 1048576).toFixed(0)} MB`);
