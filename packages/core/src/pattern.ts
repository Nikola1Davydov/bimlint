// XML Schema regular expressions (spec 5.4) translated to JavaScript RegExp with the u flag.
// XSD patterns match the whole value and treat ^ and $ as ordinary characters.

const cache = new Map<string, RegExp>();

// Character classes of XSD that JavaScript lacks or defines differently.
const outside: Record<string, string> = {
  d: "\\p{Nd}",
  D: "\\P{Nd}",
  s: "[ \\t\\n\\r]",
  S: "[^ \\t\\n\\r]",
  w: "[\\p{L}\\p{M}\\p{N}\\p{S}]", // all but punctuation, separators, other
  W: "[\\p{P}\\p{Z}\\p{C}]",
  i: "[\\p{L}_:]",
  I: "[^\\p{L}_:]",
  c: "[\\p{L}\\p{M}\\p{N}._:\\-]",
  C: "[^\\p{L}\\p{M}\\p{N}._:\\-]",
};
const inside: Record<string, string> = {
  d: "\\p{Nd}",
  s: " \\t\\n\\r",
  w: "\\p{L}\\p{M}\\p{N}\\p{S}",
  W: "\\p{P}\\p{Z}\\p{C}",
  i: "\\p{L}_:",
  c: "\\p{L}\\p{M}\\p{N}._:\\-",
};
// Characters XSD allows after a backslash as plain escapes.
const singleEscapes = new Set(["n", "r", "t", "\\", "|", ".", "?", "*", "+", "(", ")", "{", "}", "-", "[", "]", "^", "$"]);

export function translatePattern(xsd: string): string {
  let out = "";
  let inClass = false;
  for (let i = 0; i < xsd.length; i++) {
    const ch = xsd[i]!;
    if (ch === "\\") {
      const next = xsd[++i];
      if (next === undefined) throw new Error("ends with a backslash");
      if (next === "p" || next === "P") {
        // \p{..} Unicode categories and blocks: categories pass through, blocks (IsBasicLatin) do not exist in JS.
        const close = xsd.indexOf("}", i);
        const name = xsd.slice(i + 2, close);
        if (xsd[i + 1] !== "{" || close < 0) throw new Error(`malformed \\${next}`);
        if (name.startsWith("Is")) throw new Error(`Unicode blocks (\\${next}{${name}}) are not supported`);
        out += `\\${next}{${name}}`;
        i = close;
        continue;
      }
      const table = inClass ? inside : outside;
      if (table[next] !== undefined) {
        out += table[next];
      } else if (!inClass && (next === "S" || next === "D")) {
        out += outside[next];
      } else if (inClass && ["S", "D", "I", "C"].includes(next)) {
        throw new Error(`\\${next} inside a character class is not supported`);
      } else if (singleEscapes.has(next)) {
        // "-" needs no escape outside a class, and the u flag rejects \- there.
        out += next === "-" && !inClass ? "-" : `\\${next}`;
      } else {
        throw new Error(`unknown escape \\${next}`);
      }
      continue;
    }
    if (inClass) {
      if (ch === "[" ) throw new Error("character class subtraction is not supported");
      if (ch === "]") inClass = false;
      out += ch;
      continue;
    }
    if (ch === "[") {
      inClass = true;
      out += ch;
      if (xsd[i + 1] === "^") {
        out += "^";
        i++;
      }
      continue;
    }
    if (ch === "^" || ch === "$") {
      out += `\\${ch}`;
      continue;
    }
    out += ch;
  }
  if (inClass) throw new Error("unclosed character class");
  return `^(?:${out})$`;
}

/** Compiles an XSD pattern; throws with a reason when it is not valid. */
export function compilePattern(xsd: string): RegExp {
  let re = cache.get(xsd);
  if (!re) {
    re = new RegExp(translatePattern(xsd), "u");
    cache.set(xsd, re);
  }
  return re;
}
