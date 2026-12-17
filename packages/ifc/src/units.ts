// The units of an IFC model (IfcProject.UnitsInContext) and the conversion of measures to SI.

interface Raw {
  type?: number;
  value?: unknown;
  expressID?: number;
  [key: string]: unknown;
}

type Kind = "length" | "area" | "volume" | "mass" | "angle" | "time";

const PREFIX: Record<string, number> = {
  EXA: 1e18, PETA: 1e15, TERA: 1e12, GIGA: 1e9, MEGA: 1e6, KILO: 1e3, HECTO: 1e2, DECA: 1e1,
  DECI: 1e-1, CENTI: 1e-2, MILLI: 1e-3, MICRO: 1e-6, NANO: 1e-9, PICO: 1e-12, FEMTO: 1e-15, ATTO: 1e-18,
};

const UNIT_TYPE: Record<string, Kind> = {
  LENGTHUNIT: "length",
  AREAUNIT: "area",
  VOLUMEUNIT: "volume",
  MASSUNIT: "mass",
  PLANEANGLEUNIT: "angle",
  TIMEUNIT: "time",
};

const SI_NAME: Record<Kind, string> = { length: "m", area: "m2", volume: "m3", mass: "kg", angle: "rad", time: "s" };

/** Measure types whose values are in the model's units of that kind. */
const MEASURE_KIND: Record<string, Kind> = {
  IfcLengthMeasure: "length",
  IfcPositiveLengthMeasure: "length",
  IfcNonNegativeLengthMeasure: "length",
  IfcAreaMeasure: "area",
  IfcVolumeMeasure: "volume",
  IfcMassMeasure: "mass",
  IfcPlaneAngleMeasure: "angle",
  IfcPositivePlaneAngleMeasure: "angle",
  IfcTimeMeasure: "time",
};

/** The factor of an IfcSIUnit or IfcConversionBasedUnit to SI, and its kind. */
function unitFactor(u: Raw | undefined, line: (id: number) => Raw): { kind: Kind; factor: number } | undefined {
  if (!u) return undefined;
  const kind = UNIT_TYPE[String((u["UnitType"] as Raw | undefined)?.value)];
  if (!kind) return undefined;
  const conversion = u["ConversionFactor"] as Raw | undefined;
  if (conversion && typeof conversion.value === "number") {
    // IfcConversionBasedUnit: ConversionFactor is an IfcMeasureWithUnit.
    const measure = line(conversion.value);
    const component = measure["ValueComponent"] as Raw | undefined;
    const base = measure["UnitComponent"] as Raw | undefined;
    const baseUnit = base && typeof base.value === "number" ? unitFactor(line(base.value), line) : undefined;
    const v = typeof component?.value === "number" ? component.value : Number(component?.value);
    return Number.isFinite(v) ? { kind, factor: v * (baseUnit?.factor ?? 1) } : undefined;
  }
  const name = String((u["Name"] as Raw | undefined)?.value);
  const prefix = PREFIX[String((u["Prefix"] as Raw | undefined)?.value)] ?? 1;
  const power = name === "SQUARE_METRE" ? 2 : name === "CUBIC_METRE" ? 3 : 1;
  // The SI base unit of mass is the kilogram; IFC names the gram with a prefix.
  const gram = name === "GRAM" ? 1e-3 : 1;
  return { kind, factor: Math.pow(prefix, power) * gram };
}

export class ModelUnits {
  private readonly factors = new Map<Kind, number>();

  constructor(
    private readonly line: (id: number) => Raw,
    project: number | undefined,
  ) {
    if (project === undefined) return;
    const assignment = line(project)["UnitsInContext"] as Raw | undefined;
    if (!assignment || typeof assignment.value !== "number") return;
    for (const ref of (line(assignment.value)["Units"] as Raw[] | undefined) ?? []) {
      if (typeof ref?.value !== "number") continue;
      const u = unitFactor(line(ref.value), line);
      if (u) this.factors.set(u.kind, u.factor);
    }
  }

  /** Converts a value of a measure type to SI; `unit` is a unit given on the property itself. */
  toSI(value: number, dataType: string, unit?: Raw): { value: number; unit?: string } {
    const kind = MEASURE_KIND[dataType];
    if (!kind) return { value };
    const own = unitFactor(unit, this.line);
    const factor = own?.kind === kind ? own.factor : (this.factors.get(kind) ?? 1);
    // Round away the noise of the conversion (885 mm -> 0.885 m, not 0.8850000000000001).
    return { value: Number((value * factor).toPrecision(12)), unit: SI_NAME[kind] };
  }
}
