#!/usr/bin/env python3
"""Find where a model keeps the properties a Bimlint check reports as missing.

Usage: python3 candidates.py REPORT SNAPSHOT [REPORT SNAPSHOT ...] [--json out.json] [--top 5]

One pair of report and snapshot per model. For every property the reports have `missing` diagnostics
for (a canonical Set.Property), it looks at the failing elements and ranks the properties and
attributes they do have by how much the name resembles the missing one (with German and English
synonyms) and by how many failing elements carry a real value, per model. Placeholders (a value equal
to the parameter's own name) do not count as values; candidates with the same values as a better one
are marked as copies. Properties the reports have as `empty` or `value` are listed apart: they are
exported under the canonical name, so a mapping cannot help. It proposes; a person decides what means
the same. Standard library only.
"""
import argparse
import difflib
import json
import re
import sys
from collections import Counter, defaultdict

# Words that name the same thing in IFC, German offices and Revit or ArchiCAD templates.
# Keys are normalized IFC property names; values are normalized fragments.
SYNONYMS = {
    "firerating": ["fire", "feuer", "brand", "fw", "rei", "feuerwiderstand", "brandschutz"],
    "acousticrating": ["acoustic", "sound", "schall", "stc", "rw", "akust"],
    "loadbearing": ["loadbearing", "tragend", "structural", "statik", "tragwerk"],
    "isexternal": ["external", "exterior", "aussen", "außen", "function", "funktion"],
    "thermaltransmittance": ["uvalue", "uwert", "thermal", "heattransfer", "waermedurchgang", "wärmedurchgang"],
    "reference": ["reference", "typemark", "typ", "type", "kennzeichen", "bezeichnung", "mark"],
    "status": ["status", "phase", "bestand", "neu", "abbruch"],
    "handicapaccessible": ["barrierefrei", "accessible", "handicap", "ada"],
    "fireexit": ["fireexit", "flucht", "notausgang", "escape", "egress"],
    "selfclosing": ["selfclosing", "selbstschliess", "selbstschließ", "closer", "tuerschliesser", "türschließer"],
    "netfloorarea": ["area", "flaeche", "fläche", "nrf", "netarea"],
    "grossfloorarea": ["area", "flaeche", "fläche", "bgf", "grossarea"],
    "netvolume": ["volume", "volumen", "rauminhalt"],
    "grossvolume": ["volume", "volumen", "rauminhalt"],
    "netperimeter": ["perimeter", "umfang"],
    "grossperimeter": ["perimeter", "umfang"],
    "width": ["width", "breite"],
    "height": ["height", "hoehe", "höhe"],
    "length": ["length", "laenge", "länge"],
    # Client properties of German AIAs (normalized: ä -> ae, spaces dropped)
    "anschlag": ["anschlag", "handing", "hand", "swing", "din"],
    "anzahlfluegel": ["fluegel", "leaf", "leaves", "panel", "single", "double"],
    "oeffnungsart": ["oeffnung", "operation", "opening", "swing"],
    "tueroeffnungsbreite": ["breite", "width", "clearwidth", "lichte"],
    "feuerwiderstandsklasse": ["fire", "feuer", "brand", "fw", "rei"],
    "raumnummer": ["number", "nummer", "nr"],
    "raumname": ["name", "bezeichnung"],
}


# German words inside long client property names, and the IFC word whose synonyms apply.
ENGLISH = {"width": "breite", "height": "hoehe", "length": "laenge", "netfloorarea": "flaeche", "firerating": "feuerwiderstand"}


def norm(text):
    text = text.lower().replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss")
    return re.sub(r"[^a-z0-9]", "", text)


def tokens(text):
    """The words of a name: split at spaces, punctuation and camel case."""
    text = re.sub(r"([a-z])([A-Z])", r"\1 \2", text)
    return {norm(t) for t in re.split(r"[^0-9A-Za-zÄÖÜäöüß]+", text) if t}


def split(key):
    pset, _, prop = key.partition(".")
    return pset, prop


def empty(value):
    if isinstance(value, dict):
        value = value.get("value")
    return value is None or (isinstance(value, str) and not value.strip())


def plain(value):
    return value.get("value") if isinstance(value, dict) else value


def name_score(missing_prop, candidate_prop):
    """1.0 same name; 0.8 the candidate is one synonym word ("Width"); 0.75 one name contains the
    other; 0.7 a synonym is a word of the candidate; 0.6 a synonym is inside a word; else similarity."""
    a, b = norm(missing_prop), norm(candidate_prop)
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    score = difflib.SequenceMatcher(None, a, b).ratio() * 0.7
    if a in b or b in a:
        score = max(score, 0.75)
    words = tokens(candidate_prop)
    synonyms = {norm(w) for w in SYNONYMS.get(a, [])}
    synonyms |= {norm(w) for k, ws in SYNONYMS.items() if k in ENGLISH and ENGLISH[k] in a for w in ws}
    for w in synonyms:
        if not w:
            continue
        if words == {w} or b == w:
            score = max(score, 0.8)
        elif w in words:
            score = max(score, 0.7)
        elif len(w) >= 4 and w in b:
            # Short words (fw, rw, nr) only as a whole word: "rw" is inside "Feuerwiderstand".
            score = max(score, 0.6)
    return round(score, 2)


def placeholder(value, prop):
    """A template value equal to the parameter's own name ("Fire Rating" in "Fire Rating")."""
    v = plain(value)
    return isinstance(v, str) and norm(v) == norm(prop)


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def model_name(report, snapshot, path):
    model = snapshot.get("model") or {}
    return (model.get("source") or {}).get("file") or model.get("name") or path


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("files", nargs="+", help="REPORT SNAPSHOT, one pair per model")
    ap.add_argument("--json", help="write the result as JSON to this file")
    ap.add_argument("--top", type=int, default=5, help="candidates per property (default 5)")
    ap.add_argument("--min-score", type=float, default=0.5, help="lowest name score shown (default 0.5)")
    args = ap.parse_args()
    if len(args.files) % 2:
        ap.error("give the files in pairs: REPORT SNAPSHOT [REPORT SNAPSHOT ...]")

    models = []
    for i in range(0, len(args.files), 2):
        report, snapshot = load(args.files[i]), load(args.files[i + 1])
        models.append((model_name(report, snapshot, args.files[i + 1]), report, {e["id"]: e for e in snapshot["elements"]}))

    missing = defaultdict(lambda: defaultdict(list))  # property -> model -> failing elements
    rules = defaultdict(set)
    canonical = defaultdict(lambda: defaultdict(Counter))  # property -> problem -> actual values
    for name, report, elements in models:
        for d in report.get("diagnostics", []):
            subject, problem = d.get("subject") or "", d.get("problem")
            if "." not in subject or subject.startswith("@"):
                continue
            if problem == "missing" and d["element"]["id"] in elements:
                missing[subject][name].append(elements[d["element"]["id"]])
                rules[subject].add(d["rule"])
            elif problem in ("empty", "value", "data-type"):
                actual = d.get("actual")
                kind = "placeholder" if placeholder(actual, split(subject)[1]) else problem
                canonical[subject][kind][json.dumps(actual, ensure_ascii=False)] += 1

    result = []
    for subject in sorted(missing, key=lambda s: -sum(len(v) for v in missing[s].values())):
        _, prop = split(subject)
        classes = Counter(e["class"] for els in missing[subject].values() for e in els)
        found = defaultdict(lambda: defaultdict(list))  # candidate -> model -> values
        for name, els in missing[subject].items():
            for el in els:
                for key, value in (el.get("properties") or {}).items():
                    found[key][name].append((el["id"], value))
                for attr, value in (el.get("attributes") or {}).items():
                    found["@" + attr][name].append((el["id"], value))
        candidates = []
        for key, per_model in found.items():
            cprop = key[1:] if key.startswith("@") else split(key)[1]
            score = name_score(prop, cprop)
            if score < args.min_score:
                continue
            values = [v for vs in per_model.values() for _, v in vs]
            filled = [v for v in values if not empty(v) and not placeholder(v, cprop)]
            failing = sum(len(v) for v in missing[subject].values())
            candidates.append({
                "name": key,
                "attribute": key.startswith("@"),
                "nameScore": score,
                "filled": len(filled),
                "coverage": round(len(filled) / failing, 3) if failing else 0,
                "perModel": {
                    name: {"missingOn": len(missing[subject][name]),
                           "filled": sum(1 for _, v in per_model.get(name, []) if not empty(v) and not placeholder(v, cprop))}
                    for name in missing[subject]
                },
                "placeholders": sum(1 for v in values if placeholder(v, cprop)),
                "origin": dict(Counter((v.get("origin") if isinstance(v, dict) else None) or "?" for v in values)),
                "samples": [[json.loads(s), n] for s, n in Counter(json.dumps(plain(v), ensure_ascii=False) for v in filled).most_common(5)],
                "_values": {(m, i): json.dumps(plain(v)) for m, vs in per_model.items() for i, v in vs},
            })
        candidates.sort(key=lambda c: (-(c["nameScore"] * 0.6 + c["coverage"] * 0.4), c["name"]))
        for i, c in enumerate(candidates):
            for better in candidates[:i]:
                if c["filled"] and c["_values"] == better["_values"]:
                    c["copyOf"] = better["name"]
                    break
        for c in candidates:
            del c["_values"]
        result.append({
            "property": subject,
            "rules": sorted(rules[subject]),
            "missingOn": {name: len(els) for name, els in missing[subject].items()},
            "classes": dict(classes.most_common()),
            "candidates": candidates[: args.top],
        })

    present = [{"property": s, "problems": {k: dict(v.most_common(5)) for k, v in kinds.items()}} for s, kinds in sorted(canonical.items())]

    if args.json:
        with open(args.json, "w", encoding="utf-8") as f:
            json.dump({"missing": result, "presentButFailing": present}, f, ensure_ascii=False, indent=2)

    for r in result:
        cls = ", ".join(f"{c} {n}" for c, n in r["classes"].items())
        where = "; ".join(f"{m}: {n}" for m, n in r["missingOn"].items())
        print(f"\n{r['property']}  missing on {where} ({cls}); rules: {', '.join(r['rules'])}")
        if not r["candidates"]:
            print("  no candidate: no property or attribute of the failing elements has a similar name.")
            print("  Type objects' own attributes are not in the snapshot; the information is probably not in the model.")
        for c in r["candidates"]:
            cover = ", ".join(f"{m} {p['filled']}/{p['missingOn']}" for m, p in c["perModel"].items())
            notes = []
            if c["filled"] == 0 and c["placeholders"]:
                notes.append("in the template but only placeholders: fill it")
            elif c["placeholders"]:
                notes.append(f"{c['placeholders']} placeholders")
            if c["attribute"]:
                notes.append("an attribute: a mapping cannot point to it")
            if c.get("copyOf"):
                notes.append(f"same values as {c['copyOf']}")
            if c["origin"] and not c["attribute"]:
                notes.append("on the " + ", ".join(f"{k} {n}" for k, n in c["origin"].items()))
            samples = "; ".join(f"{json.dumps(v, ensure_ascii=False)} ×{n}" for v, n in c["samples"])
            line = f"  {c['name']}  name {c['nameScore']:.2f}, filled {cover}"
            print(line + ("; " + "; ".join(notes) if notes else "") + (f"\n      values: {samples}" if samples else ""))

    if present:
        print("\nExported under the canonical name but failing (a mapping cannot help; fix values or the source parameter):")
        for p in present:
            kinds = "; ".join(f"{k}: " + ", ".join(f"{v} ×{n}" for v, n in vals.items()) for k, vals in p["problems"].items())
            print(f"  {p['property']}  {kinds}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
