// IFC file -> Bimlint snapshot (spec 3), with web-ifc.
//
// Every object of the model becomes an element: products (walls, doors, spaces, storeys, …),
// groups (zones, systems) and the project. Each element gets its direct IFC attributes, its
// effective properties (the type's, replaced by its own), quantities, classifications, materials
// and its relations to the elements it is part of. Measures are converted to SI units.

import { IfcClasses, ifcTypeName } from "@bimlint/core";
import type { Element, IfcSchema, ModelScalar, ModelValue, Relation, Snapshot } from "@bimlint/core";
import { IfcAPI } from "web-ifc";
import { ModelUnits } from "./units.js";

/** A value as web-ifc returns it: { type, value, name } for simple values, { type: 5, value: id } for references. */
interface Raw {
  type?: number;
  value?: unknown;
  name?: string;
  expressID?: number;
  [key: string]: unknown;
}

const REF = 5;
const SKIPPED_ATTRIBUTES = new Set(["expressID", "type", "OwnerHistory", "ObjectPlacement", "Representation", "PredefinedType"]);
// Defined types that are plain text: their values go into the snapshot without a wrapper.
const TEXT_TYPES = new Set(["IfcLabel", "IfcText", "IfcIdentifier", "IfcGloballyUniqueId"]);

export interface ReadOptions {
  /** The file name to record in snapshot.model.source. */
  fileName?: string;
}

function schemaOf(raw: string): IfcSchema {
  const s = raw.toUpperCase();
  if (s === "IFC2X3") return "IFC2X3";
  if (s === "IFC4") return "IFC4";
  if (s.startsWith("IFC4X3")) return "IFC4X3_ADD2";
  throw new Error(`IFC schema ${raw} is not supported (IFC2X3, IFC4 and IFC4X3_ADD2 are)`);
}

class Reader {
  private readonly lines = new Map<number, Raw>();
  private readonly units: ModelUnits;
  private readonly classes: IfcClasses;

  constructor(
    private readonly api: IfcAPI,
    private readonly model: number,
    readonly schema: IfcSchema,
  ) {
    this.classes = new IfcClasses(schema);
    this.units = new ModelUnits((id) => this.line(id), this.ids("IFCPROJECT")[0]);
  }

  line(id: number): Raw {
    let l = this.lines.get(id);
    if (!l) {
      l = this.api.GetLine(this.model, id) as Raw;
      this.lines.set(id, l);
    }
    return l;
  }

  ids(typeName: string): number[] {
    const code = this.api.GetTypeCodeFromName(typeName);
    const v = this.api.GetLineIDsWithType(this.model, code, true);
    const out: number[] = [];
    for (let i = 0; i < v.size(); i++) out.push(v.get(i));
    return out.sort((a, b) => a - b);
  }

  className(id: number): string {
    const name = this.api.GetNameFromTypeCode(this.api.GetLineType(this.model, id));
    return this.classes.canonical(name) ?? name;
  }

  deref(r: unknown): Raw | undefined {
    const h = r as Raw | null | undefined;
    if (!h || h.type !== REF || typeof h.value !== "number") return undefined;
    return this.line(h.value);
  }

  refs(r: unknown): Raw[] {
    return Array.isArray(r) ? r.map((x) => this.deref(x)).filter((x): x is Raw => x !== undefined) : [];
  }

  text(r: unknown): string | undefined {
    const v = (r as Raw | null | undefined)?.value;
    return typeof v === "string" ? v : undefined;
  }

  /** A simple value with its data type, converted to SI when it is a measure. */
  value(r: unknown, unitRef?: unknown): { value: ModelScalar; dataType?: string; unit?: string } | undefined {
    const raw = r as Raw | null | undefined;
    if (!raw || raw.type === REF || typeof raw !== "object") return undefined;
    let v = raw.value as unknown;
    const dataType = raw.name ? ifcTypeName(raw.name) : undefined;
    if (dataType === "IfcLogical" && v === "UNKNOWN") v = null;
    if (typeof v === "string" && raw.type === 3 && (dataType === "IfcBoolean" || dataType === "IfcLogical")) v = v === "T" || v === "TRUE";
    if (typeof v !== "string" && typeof v !== "number" && typeof v !== "boolean") return undefined;
    if (typeof v === "number" && dataType) {
      const converted = this.units.toSI(v, dataType, this.deref(unitRef));
      return { value: converted.value, dataType, ...(converted.unit ? { unit: converted.unit } : {}) };
    }
    return { value: v, ...(dataType ? { dataType } : {}) };
  }

  read(fileName?: string): Snapshot {
    const objects = new Set(this.ids("IFCOBJECTDEFINITION"));
    for (const id of this.ids("IFCTYPEOBJECT")) objects.delete(id);
    const elementIds = [...objects].sort((a, b) => a - b);

    const typeOf = new Map<number, number>();
    const psets = new Map<number, number[]>(); // object -> property set definitions
    const classifications = new Map<number, Raw[]>();
    const materials = new Map<number, Raw[]>();
    const partOf = new Map<number, { id: number; relation: Relation }[]>();
    const push = <T>(m: Map<number, T[]>, key: number, v: T) => m.set(key, [...(m.get(key) ?? []), v]);
    const relate = (child: Raw | undefined, parent: Raw | undefined, relation: Relation) => {
      if (child?.expressID !== undefined && parent?.expressID !== undefined) push(partOf, child.expressID, { id: parent.expressID, relation });
    };

    for (const id of this.ids("IFCRELATIONSHIP")) {
      const rel = this.line(id);
      const cls = this.className(id);
      switch (cls) {
        case "IfcRelDefinesByType": {
          const type = this.deref(rel["RelatingType"]);
          for (const o of this.refs(rel["RelatedObjects"])) if (type?.expressID !== undefined) typeOf.set(o.expressID!, type.expressID);
          break;
        }
        case "IfcRelDefinesByProperties": {
          const def = this.deref(rel["RelatingPropertyDefinition"]);
          for (const o of this.refs(rel["RelatedObjects"])) if (def?.expressID !== undefined) push(psets, o.expressID!, def.expressID);
          break;
        }
        case "IfcRelAssociatesClassification": {
          const c = this.deref(rel["RelatingClassification"]);
          for (const o of this.refs(rel["RelatedObjects"])) if (c) push(classifications, o.expressID!, c);
          break;
        }
        case "IfcRelAssociatesMaterial": {
          const m = this.deref(rel["RelatingMaterial"]);
          for (const o of this.refs(rel["RelatedObjects"])) if (m) push(materials, o.expressID!, m);
          break;
        }
        case "IfcRelContainedInSpatialStructure": {
          const parent = this.deref(rel["RelatingStructure"]);
          for (const o of this.refs(rel["RelatedElements"])) relate(o, parent, "contained");
          break;
        }
        case "IfcRelAggregates":
        case "IfcRelNests": {
          const parent = this.deref(rel["RelatingObject"]);
          for (const o of this.refs(rel["RelatedObjects"])) relate(o, parent, cls === "IfcRelAggregates" ? "aggregated" : "nested");
          break;
        }
        case "IfcRelAssignsToGroup": {
          const parent = this.deref(rel["RelatingGroup"]);
          for (const o of this.refs(rel["RelatedObjects"])) relate(o, parent, "group");
          break;
        }
        // A door fills an opening, the opening voids a wall: both are "fills" (spec 3), so a door
        // is part of the wall it sits in.
        case "IfcRelFillsElement":
          relate(this.deref(rel["RelatedBuildingElement"]), this.deref(rel["RelatingOpeningElement"]), "fills");
          break;
        case "IfcRelVoidsElement":
          relate(this.deref(rel["RelatedOpeningElement"]), this.deref(rel["RelatingBuildingElement"]), "fills");
          break;
      }
    }

    const elements = elementIds.map((id) => {
      const raw = this.line(id);
      const el: Element = { id: this.text(raw["GlobalId"]) ?? `#${id}`, class: this.className(id) };
      const predefined = this.text(raw["PredefinedType"]);
      if (predefined) el.predefinedType = predefined;

      const attributes: Record<string, ModelValue> = {};
      for (const [key, v] of Object.entries(raw)) {
        if (SKIPPED_ATTRIBUTES.has(key)) continue;
        const val = this.value(v);
        if (!val) continue;
        attributes[key] = !val.dataType || TEXT_TYPES.has(val.dataType) || typeof val.value !== "number" ? val.value : val;
      }
      if (Object.keys(attributes).length) el.attributes = attributes;

      const properties: Record<string, ModelValue> = {};
      const type = typeOf.get(id);
      if (type !== undefined) {
        const typeLine = this.line(type);
        for (const p of this.refs(typeLine["HasPropertySets"])) this.addPropertySet(p, "type", properties);
      }
      for (const def of psets.get(id) ?? []) this.addPropertySet(this.line(def), "instance", properties);
      if (Object.keys(properties).length) el.properties = properties;

      const cls = [...(type !== undefined ? classifications.get(type) ?? [] : []), ...(classifications.get(id) ?? [])]
        .map((c) => this.classification(c))
        .filter((c): c is { system: string; code: string; name?: string } => c !== undefined);
      if (cls.length) el.classifications = cls;

      const mats = [...new Set([...(materials.get(id) ?? []), ...(type !== undefined ? materials.get(type) ?? [] : [])].flatMap((m) => this.materialNames(m)))];
      if (mats.length) el.materials = mats;

      return { el, expressId: id };
    });

    const globalIdOf = new Map(elements.map(({ el, expressId }) => [expressId, el.id]));
    for (const { el, expressId } of elements) {
      const rels = (partOf.get(expressId) ?? [])
        .filter((r) => globalIdOf.has(r.id))
        .map((r) => ({ id: globalIdOf.get(r.id)!, relation: r.relation }));
      if (rels.length) el.partOf = rels;
    }

    const project = this.ids("IFCPROJECT")[0];
    const name = project !== undefined ? this.text(this.line(project)["Name"]) : undefined;
    return {
      bimlint: "0.1",
      model: {
        schema: this.schema,
        ...(name ? { name } : {}),
        source: { tool: "@bimlint/ifc", ...(fileName ? { file: fileName } : {}) },
      },
      elements: elements.map((e) => e.el),
    };
  }

  private addPropertySet(def: Raw, origin: "instance" | "type", out: Record<string, ModelValue>): void {
    const setName = this.text(def["Name"]);
    if (!setName) return;
    // Property sets carry HasProperties; quantity sets (IfcElementQuantity) carry Quantities.
    for (const p of [...this.refs(def["HasProperties"]), ...this.refs(def["Quantities"])]) {
      const propName = this.text(p["Name"]);
      if (!propName) continue;
      const key = `${setName}.${propName}`;
      const cls = this.className(p.expressID!);
      let val: ReturnType<Reader["value"]>;
      if (cls === "IfcPropertySingleValue") {
        val = p["NominalValue"] ? this.value(p["NominalValue"], p["Unit"]) : { value: null };
      } else if (cls === "IfcPropertyEnumeratedValue") {
        const vals = (Array.isArray(p["EnumerationValues"]) ? p["EnumerationValues"] : []).map((x) => this.value(x)).filter((x) => x !== undefined);
        val = vals.length === 0 ? { value: null } : vals.length === 1 ? vals[0] : { value: vals.map((x) => String(x!.value)).join(", ") };
      } else if (cls.startsWith("IfcQuantity")) {
        const field = Object.keys(p).find((k) => k.endsWith("Value") && k !== "Formula");
        val = field ? this.value(p[field], p["Unit"]) : undefined;
      } else {
        continue; // bounded, list, table and reference values are not read yet
      }
      if (!val) continue;
      out[key] = { ...val, origin };
    }
  }

  private classification(c: Raw): { system: string; code: string; name?: string } | undefined {
    const cls = this.className(c.expressID!);
    if (cls !== "IfcClassificationReference") return undefined;
    // IFC4: Identification; IFC2X3: ItemReference.
    const code = this.text(c["Identification"]) ?? this.text(c["ItemReference"]);
    let source = this.deref(c["ReferencedSource"]);
    // A reference can point to a parent reference; the system is the classification at the top.
    while (source && this.className(source.expressID!) === "IfcClassificationReference") source = this.deref(source["ReferencedSource"]);
    const system = source ? this.text(source["Name"]) : undefined;
    if (!system || code === undefined) return undefined;
    const name = this.text(c["Name"]);
    return { system, code, ...(name ? { name } : {}) };
  }

  private materialNames(m: Raw): string[] {
    const cls = this.className(m.expressID!);
    switch (cls) {
      case "IfcMaterial":
        return [this.text(m["Name"])].filter((x): x is string => !!x);
      case "IfcMaterialLayerSetUsage": {
        const set = this.deref(m["ForLayerSet"]);
        return set ? this.materialNames(set) : [];
      }
      case "IfcMaterialProfileSetUsage": {
        const set = this.deref(m["ForProfileSet"]);
        return set ? this.materialNames(set) : [];
      }
      case "IfcMaterialLayerSet":
        return this.refs(m["MaterialLayers"]).flatMap((l) => this.refs([l["Material"]]).flatMap((x) => this.materialNames(x)));
      case "IfcMaterialProfileSet":
        return this.refs(m["MaterialProfiles"]).flatMap((l) => this.refs([l["Material"]]).flatMap((x) => this.materialNames(x)));
      case "IfcMaterialConstituentSet":
        return this.refs(m["MaterialConstituents"]).flatMap((l) => this.refs([l["Material"]]).flatMap((x) => this.materialNames(x)));
      case "IfcMaterialList":
        return this.refs(m["Materials"]).flatMap((x) => this.materialNames(x));
      default:
        return [];
    }
  }
}

export interface WebIfcOptions {
  /** The folder web-ifc.wasm is served from (a URL in a browser), when it is not next to the script. */
  wasmPath?: string;
  /** Use the single-threaded build: pages without cross-origin isolation have no shared memory. */
  singleThread?: boolean;
}

let api: Promise<IfcAPI> | undefined;
let settings: WebIfcOptions = {};

/** Says where web-ifc finds its WebAssembly; call it before the first readIfc. */
export function configureWebIfc(options: WebIfcOptions): void {
  if (api) throw new Error("configureWebIfc comes before the first readIfc");
  settings = { ...options };
}

function ifcApi(): Promise<IfcAPI> {
  api ??= (async () => {
    const a = new IfcAPI();
    if (settings.wasmPath !== undefined) a.SetWasmPath(settings.wasmPath, true);
    await a.Init(undefined, settings.singleThread);
    return a;
  })();
  return api;
}

/** Reads an IFC file's content into a snapshot. */
export async function readIfc(data: Uint8Array, options: ReadOptions = {}): Promise<Snapshot> {
  const a = await ifcApi();
  const model = a.OpenModel(data);
  try {
    if (model < 0) throw new Error("the file could not be read as IFC");
    return new Reader(a, model, schemaOf(a.GetModelSchema(model))).read(options.fileName);
  } finally {
    a.CloseModel(model);
  }
}
