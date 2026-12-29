// Evaluation of a project against a snapshot (spec 8) and the report (spec 9).

import { sha256Hex } from "./sha256.js";
import { ConfigError } from "./errors.js";
import { IfcClasses } from "./ifc.js";
import type { Project, Rule } from "./load.js";
import type {
  ClassificationConstraint,
  Diagnostic,
  Element,
  ModelScalar,
  ModelValue,
  PartOfConstraint,
  PhaseScheme,
  Problem,
  Report,
  RuleResult,
  Scalar,
  Selector,
  Severity,
  SeveritySetting,
  Snapshot,
  ValueConstraint,
  ValueConstraintObject,
  When,
} from "./model.js";
import { compilePattern } from "./pattern.js";
import { messages } from "./messages.js";
import type { Bound, Language, Messages } from "./messages.js";
import { formatIn, numbersEqual, parseQuantity, unitOf } from "./units.js";
import type { Quantity } from "./units.js";

export const TOOL = { name: "bimlint", version: "0.2.0" };

export const HOAI = ["LPH1", "LPH2", "LPH3", "LPH4", "LPH5", "LPH6", "LPH7", "LPH8", "LPH9"];

export interface EvaluateOptions {
  /** The date exceptions are compared with (YYYY-MM-DD); today by default. */
  today?: string;
  /** The language of messages and warnings: "en" (default) or "de". */
  language?: Language;
}

export interface CheckResult {
  report: Report;
  /** Things the user should know that are not problems of the model (an incomplete context, unknown classes). */
  warnings: string[];
  /** Fingerprints of every problem found, suppressed ones included: the content of a new baseline. */
  fingerprints: string[];
}

/** One failed condition. */
interface Failure {
  problem: Problem;
  actual?: ModelScalar;
  message: string;
}

interface Found {
  value: ModelScalar;
  unit?: string;
  dataType?: string;
}

// ---------------------------------------------------------------------------------------------
// Values

function unwrap(v: ModelValue): Found {
  if (v !== null && typeof v === "object") {
    return { value: v.value, ...(v.unit ? { unit: v.unit } : {}), ...(v.dataType ? { dataType: v.dataType } : {}) };
  }
  return { value: v };
}

/** Empty: null, the empty text or text of only white space (spec 5.2). */
function isEmpty(v: ModelScalar): boolean {
  return v === null || (typeof v === "string" && v.trim() === "");
}

function normalize(c: ValueConstraint | undefined): ValueConstraintObject {
  if (c === null || c === undefined) return {};
  if (Array.isArray(c)) return { in: c };
  if (typeof c === "object") return c;
  return { equals: c };
}

/** The constraint as a diagnostic shows it; nothing for a plain presence check. */
function expectedOf(c: ValueConstraint | undefined): ValueConstraint | undefined {
  if (c === null || c === undefined) return undefined;
  if (Array.isArray(c)) return { in: c };
  if (typeof c === "object") return Object.keys(c).length ? c : undefined;
  return { equals: c };
}

function show(m: Messages, v: ModelScalar, q?: Quantity): string {
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "number") return m.number(formatIn(v, q));
  return String(v);
}

/** A literal of a profile as a message shows it: numbers and quantities in the language's way. */
function showLiteral(m: Messages, literal: Scalar): string {
  if (typeof literal === "number") return m.number(String(literal));
  if (typeof literal === "string") {
    try {
      if (parseQuantity(literal)) return m.number(literal);
    } catch {
      // not a quantity: shown as written
    }
  }
  return String(literal);
}

const NUMERIC_TYPES = new Set(["IfcReal", "IfcInteger", "IfcPositiveInteger", "IfcNumericMeasure", "IfcCountMeasure"]);
const BOOLEAN_TYPES = new Set(["IfcBoolean", "IfcLogical"]);

function isNumericType(t: string): boolean {
  return NUMERIC_TYPES.has(t) || (t.endsWith("Measure") && t !== "IfcDescriptiveMeasure");
}

/** Without a data type in the snapshot, the kind of the value must fit the required type. */
function dataTypeFits(found: Found, required: string): boolean {
  if (found.dataType) return found.dataType.toLowerCase() === required.toLowerCase();
  if (typeof found.value === "boolean") return BOOLEAN_TYPES.has(required);
  if (typeof found.value === "number") return isNumericType(required);
  return !BOOLEAN_TYPES.has(required) && !isNumericType(required);
}

export class Evaluator {
  private readonly warnings: string[] = [];
  private readonly warned = new Set<string>();
  private readonly classes: IfcClasses;
  private readonly byId: Map<string, Element>;
  private readonly m: Messages;

  constructor(
    private readonly project: Project,
    private readonly snapshot: Snapshot,
    private readonly options: EvaluateOptions = {},
  ) {
    this.classes = new IfcClasses(snapshot.model.schema);
    this.byId = new Map(snapshot.elements.map((e) => [e.id, e]));
    this.m = messages(options.language);
  }

  private warn(message: string): void {
    if (this.warned.has(message)) return;
    this.warned.add(message);
    this.warnings.push(message);
  }

  /** Spec 6: warn when a profile is written for other IFC schemas than the model's. */
  private checkSchemas(): void {
    const family = (s: string) => s.toUpperCase().replace(/_(ADD|TC)\d+$/, "");
    const model = family(this.snapshot.model.schema);
    for (const p of this.project.profiles) {
      if (!p.ifc?.length || p.ifc.some((s) => family(s) === model)) continue;
      this.warn(this.m.schemaMismatch(p.id, p.ifc, this.snapshot.model.schema));
    }
  }

  /** A typed comparison of a literal with a model value (spec 5.1). */
  private quantity(literal: string | number, found: Found, rule: Rule): Quantity | undefined {
    let q: Quantity | undefined;
    try {
      q = parseQuantity(literal);
    } catch (e) {
      throw new ConfigError(`${rule.id}: ${(e as Error).message}`);
    }
    if (q?.kind && found.unit) {
      const modelKind = unitOf(found.unit)?.kind;
      if (modelKind && modelKind !== q.kind) {
        throw new ConfigError(`${rule.id}: "${literal}" is a ${q.kind}, but the model value is in ${found.unit} (${modelKind})`);
      }
    }
    return q;
  }

  private literalMatches(literal: Scalar, found: Found, rule: Rule): boolean {
    const v = found.value;
    if (typeof v === "boolean") {
      if (typeof literal === "boolean") return literal === v;
      const t = String(literal).toLowerCase();
      return (t === "true" || t === "false") && (t === "true") === v;
    }
    if (typeof v === "number") {
      if (typeof literal === "boolean") return false;
      const q = this.quantity(literal, found, rule);
      return q !== undefined && numbersEqual(q.si, v);
    }
    return String(literal) === v;
  }

  /** Checks a present, non-empty value against the value keys of a constraint. */
  private checkValue(c: ValueConstraintObject, found: Found, label: string, rule: Rule): Failure | undefined {
    const v = found.value as Scalar;
    const m = this.m;
    if (c.dataType !== undefined && !dataTypeFits(found, c.dataType)) {
      const has = found.dataType ?? typeof v;
      return { problem: "data-type", actual: v, message: m.dataType(label, String(has), c.dataType) };
    }
    if (c.equals !== undefined && !this.literalMatches(c.equals, found, rule)) {
      const q = typeof v === "number" && typeof c.equals !== "boolean" ? this.quantity(c.equals, found, rule) : undefined;
      return { problem: "value", actual: v, message: m.notEquals(label, show(m, v, q), showLiteral(m, c.equals)) };
    }
    if (c.in !== undefined && !c.in.some((l) => this.literalMatches(l, found, rule))) {
      // A number is shown in the unit of the first literal that has one: "54.1 mm is not one of 54 mm, …".
      const withUnit = typeof v === "number" ? c.in.find((l) => typeof l === "string" && parseQuantity(l)?.unit) : undefined;
      const q = withUnit !== undefined ? this.quantity(withUnit as string, found, rule) : undefined;
      return { problem: "value", actual: v, message: m.notIn(label, show(m, v, q), c.in.map((l) => showLiteral(m, l))) };
    }
    if (c.pattern !== undefined) {
      let re: RegExp;
      try {
        re = compilePattern(c.pattern);
      } catch (e) {
        throw new ConfigError(`${rule.id}: pattern ${c.pattern} is not a valid XML Schema expression: ${(e as Error).message}`);
      }
      if (!re.test(String(v))) {
        return { problem: "value", actual: v, message: m.noMatch(label, show(m, v), c.pattern) };
      }
    }
    const bounds: [Bound, (a: number, b: number) => boolean][] = [
      ["min", (a, b) => a >= b || numbersEqual(a, b)],
      ["max", (a, b) => a <= b || numbersEqual(a, b)],
      ["minExclusive", (a, b) => a > b && !numbersEqual(a, b)],
      ["maxExclusive", (a, b) => a < b && !numbersEqual(a, b)],
    ];
    for (const [key, ok] of bounds) {
      const literal = c[key] as string | number | undefined;
      if (literal === undefined) continue;
      if (typeof v !== "number") {
        return { problem: "value", actual: v, message: m.notNumber(label, show(m, v)) };
      }
      const q = this.quantity(literal, found, rule);
      if (!q) throw new ConfigError(`${rule.id}: ${key} "${literal}" is not a number`);
      if (!ok(v, q.si)) {
        return { problem: "value", actual: v, message: m.bound(key, label, show(m, v, q), showLiteral(m, literal)) };
      }
    }
    const length = [...String(v)].length;
    if (c.minLength !== undefined && length < c.minLength) {
      return { problem: "value", actual: v, message: m.shorter(label, show(m, v), c.minLength) };
    }
    if (c.maxLength !== undefined && length > c.maxLength) {
      return { problem: "value", actual: v, message: m.longer(label, show(m, v), c.maxLength) };
    }
    return undefined;
  }

  /** The value of a property or an attribute; properties fall back to their IFC aliases (spec 7.5). */
  private lookup(el: Element, key: string): Found | undefined {
    if (key.startsWith("@")) {
      const v = el.attributes?.[key.slice(1)];
      return v === undefined ? undefined : unwrap(v);
    }
    for (const name of [key, ...(this.project.aliases.get(key) ?? [])]) {
      const v = el.properties?.[name];
      if (v !== undefined) return unwrap(v);
    }
    return undefined;
  }

  /** A property or attribute condition (spec 4.2, 4.3). */
  private checkScalar(el: Element, key: string, constraint: ValueConstraint, rule: Rule): Failure | undefined {
    const c = normalize(constraint);
    const found = this.lookup(el, key);
    const absent = found === undefined || (c.optional === true && isEmpty(found.value));
    if (c.prohibited) {
      return found === undefined ? undefined : { problem: "prohibited-property", actual: found.value, message: this.m.prohibitedProperty(key) };
    }
    if (absent) {
      return c.optional ? undefined : { problem: "missing", message: this.m.missing(key) };
    }
    if (isEmpty(found.value)) return { problem: "empty", actual: found.value, message: this.m.empty(key) };
    return this.checkValue(c, found, key, rule);
  }

  private checkClassification(el: Element, c: ClassificationConstraint, rule: Rule): Failure | undefined {
    const entries = (el.classifications ?? []).filter((x) => x.system === c.system);
    const label = this.m.classification(c.system);
    if (entries.length === 0) return { problem: "missing", message: this.m.missing(label) };
    const codes = entries.filter((x) => !isEmpty(x.code));
    if (codes.length === 0) return { problem: "empty", actual: entries[0]!.code, message: this.m.emptyCode(label) };
    const cc = normalize(c.code);
    let first: Failure | undefined;
    for (const x of codes) {
      const f = this.checkValue(cc, { value: x.code }, this.m.classificationCode(c.system), rule);
      if (!f) return undefined;
      first ??= f;
    }
    return first;
  }

  private checkMaterial(el: Element, constraint: ValueConstraint, rule: Rule): Failure | undefined {
    const names = (el.materials ?? []).filter((m) => !isEmpty(m));
    if (names.length === 0) return { problem: "missing", message: this.m.missing(this.m.material) };
    const c = normalize(constraint);
    let first: Failure | undefined;
    for (const m of names) {
      const f = this.checkValue(c, { value: m }, this.m.material, rule);
      if (!f) return undefined;
      first ??= f;
    }
    return first;
  }

  private matchesPart(parent: Element, c: PartOfConstraint): boolean {
    return this.classes.isA(parent.class, c.class) && (!c.predefinedType || parent.predefinedType === c.predefinedType);
  }

  /**
   * The spatial containers of an element (spec 4.2): where it is contained, or, for a part of an
   * aggregate that is not contained itself, where the aggregate is, as IFC places such parts.
   */
  private containers(el: Element, seen = new Set<string>()): Element[] {
    if (seen.has(el.id)) return [];
    seen.add(el.id);
    const links = el.partOf ?? [];
    const contained = links.filter((l) => l.relation === "contained");
    const via = contained.length ? contained : links.filter((l) => l.relation === "aggregated");
    const result: Element[] = [];
    for (const l of via) {
      const parent = this.byId.get(l.id);
      if (!parent) {
        this.warn(this.m.missingParent(el.id, l.id));
        continue;
      }
      if (contained.length) result.push(parent);
      else result.push(...this.containers(parent, seen));
    }
    return result;
  }

  /** True when the element is part of an element of the class, directly or through a chain. */
  private isPartOf(el: Element, c: PartOfConstraint): boolean {
    if (c.relation === "contained") return this.containers(el).some((p) => this.matchesPart(p, c));
    const seen = new Set<string>([el.id]);
    let frontier = [el];
    while (frontier.length) {
      const next: Element[] = [];
      for (const e of frontier) {
        for (const rel of e.partOf ?? []) {
          if (c.relation && rel.relation !== c.relation) continue;
          if (seen.has(rel.id)) continue;
          seen.add(rel.id);
          const parent = this.byId.get(rel.id);
          if (!parent) {
            this.warn(this.m.missingParent(e.id, rel.id));
            continue;
          }
          if (this.matchesPart(parent, c)) return true;
          next.push(parent);
        }
      }
      frontier = next;
    }
    return false;
  }

  private checkCondition(el: Element, key: string, constraint: unknown, rule: Rule): Failure | undefined {
    if (key === "classification") return this.checkClassification(el, constraint as ClassificationConstraint, rule);
    if (key === "material") return this.checkMaterial(el, constraint as ValueConstraint, rule);
    if (key === "partOf") {
      const c = constraint as PartOfConstraint;
      if (this.isPartOf(el, c)) return undefined;
      return { problem: "not-part-of", message: this.m.notPartOf(el.class, c.class, c.relation) };
    }
    return this.checkScalar(el, key, constraint as ValueConstraint, rule);
  }

  // -------------------------------------------------------------------------------------------
  // Selection, context and severity

  private matchesClass(el: Element, s: Selector): boolean {
    const wanted = Array.isArray(s.class) ? s.class : [s.class];
    return wanted.some((cls) => {
      if (!this.classes.has(cls)) {
        this.warn(this.m.unknownClass(cls, this.snapshot.model.schema));
      }
      if (s.exactClass) return (this.classes.canonical(el.class) ?? el.class) === (this.classes.canonical(cls) ?? cls);
      return this.classes.isA(el.class, cls);
    });
  }

  private selects(s: Selector, el: Element, rule: Rule | undefined): boolean {
    if (!this.matchesClass(el, s)) return false;
    if (s.predefinedType !== undefined) {
      const wanted = Array.isArray(s.predefinedType) ? s.predefinedType : [s.predefinedType];
      let actual = el.predefinedType;
      if (actual === "USERDEFINED") {
        const ot = el.attributes?.["ObjectType"];
        actual = ot === undefined ? undefined : String(unwrap(ot).value ?? "");
      }
      if (actual === undefined || !wanted.includes(actual)) return false;
    }
    for (const [key, c] of Object.entries(s.where ?? {})) {
      // Conditions of overrides have no rule; a placeholder keeps error messages useful.
      const r = rule ?? ({ id: "overrides" } as Rule);
      if (this.checkCondition(el, key, c, r)) return false;
    }
    return true;
  }

  private phaseApplies(when: When, scheme: PhaseScheme, rule: Rule): boolean | undefined {
    const phase = this.project.context["phase"];
    if (phase === undefined) return undefined;
    const p = when.phase!;
    if (typeof p === "string") return p === phase;
    if (Array.isArray(p)) return p.includes(phase);
    const order = scheme === "hoai" ? HOAI : scheme;
    const index = (code: string, what: string) => {
      const i = order.indexOf(code);
      if (i < 0) throw new ConfigError(`${rule.id}: ${what} ${code} is not in the phase scheme (${order.join(", ")})`);
      return i;
    };
    const at = index(phase, "the context phase");
    const from = p.from !== undefined ? index(p.from, "phase") : 0;
    const to = p.to !== undefined ? index(p.to, "phase") : order.length - 1;
    return at >= from && at <= to;
  }

  /** Whether a rule applies in the context: undefined when it does, else the reason (spec 4.4). */
  private skipReason(rule: Rule): "phase" | "discipline" | undefined {
    const when = rule.requirement.when;
    if (!when) return undefined;
    if (when.phase !== undefined) {
      const ok = this.phaseApplies(when, rule.phaseScheme, rule);
      if (ok === undefined) this.warn(this.m.noPhase);
      if (!ok) return "phase";
    }
    if (when.discipline !== undefined) {
      const d = this.project.context["discipline"];
      if (d === undefined) {
        this.warn(this.m.noDiscipline);
        return "discipline";
      }
      const wanted = Array.isArray(when.discipline) ? when.discipline : [when.discipline];
      if (!wanted.includes(d)) return "discipline";
    }
    return undefined;
  }

  /** Wildcard entries first, then exact rule ids (spec 7.3). */
  private static apply(current: SeveritySetting, settings: Record<string, SeveritySetting>, ruleId: string): SeveritySetting {
    let result = current;
    for (const [key, s] of Object.entries(settings)) {
      if (!key.includes("*")) continue;
      const re = new RegExp("^" + key.split("*").map((x) => x.replace(/[.+?^${}()|[\]\\/]/g, "\\$&")).join(".*") + "$");
      if (re.test(ruleId)) result = s;
    }
    const exact = settings[ruleId];
    return exact ?? result;
  }

  private ruleSeverity(rule: Rule): SeveritySetting {
    return Evaluator.apply(rule.requirement.severity ?? "error", this.project.severities, rule.id);
  }

  private elementSeverity(rule: Rule, base: SeveritySetting, el: Element): SeveritySetting {
    let s = base;
    for (const o of this.project.overrides) {
      if (this.selects(o.for, el, undefined)) s = Evaluator.apply(s, o.rules, rule.id);
    }
    return s;
  }

  // -------------------------------------------------------------------------------------------
  // The procedure of spec 8

  run(): CheckResult {
    this.checkSchemas();
    const elements = this.snapshot.elements;
    const order = new Map(elements.map((e, i) => [e.id, i]));
    const diagnostics: Diagnostic[] = [];
    const ruleResults: RuleResult[] = [];
    const checkedByRule = new Map<string, Element[]>();

    for (const rule of this.project.rules) {
      const req = rule.requirement;
      const severity = this.ruleSeverity(rule);
      const result: RuleResult = { id: rule.id, title: req.title, severity, applied: true };
      ruleResults.push(result);

      const anOverrideTurnsOn = this.project.overrides.some((o) =>
        Object.entries(o.rules).some(([k, s]) => s !== "off" && Evaluator.apply("off", { [k]: s }, rule.id) !== "off"),
      );
      if (severity === "off" && !anOverrideTurnsOn) {
        result.applied = false;
        result.reason = "off";
        continue;
      }
      const reason = this.skipReason(rule);
      if (reason) {
        result.applied = false;
        result.reason = reason;
        continue;
      }

      const checked: Element[] = [];
      const found: { el: Element; cond: number; severity: Severity; key: string | null; failure: Failure; expected?: ValueConstraint }[] = [];
      const failedKeys = new Map<string, Set<string>>();
      const conditions = Object.entries(req.require ?? {});

      for (const el of elements) {
        if (!this.selects(req.for, el, rule)) continue;
        const s = this.elementSeverity(rule, severity, el);
        if (s === "off") continue;
        checked.push(el);
        if (req.prohibited) {
          found.push({ el, cond: 0, severity: s, key: null, failure: { problem: "prohibited-element", message: this.m.prohibitedElement(el.class) } });
          continue;
        }
        conditions.forEach(([key, c], i) => {
          const failure = this.checkCondition(el, key, c, rule);
          if (!failure) return;
          const expected = key === "classification" || key === "partOf" ? undefined : expectedOf(c as ValueConstraint);
          found.push({ el, cond: i, severity: s, key, failure, ...(expected !== undefined ? { expected } : {}) });
          if (!failedKeys.has(el.id)) failedKeys.set(el.id, new Set());
          failedKeys.get(el.id)!.add(key);
        });
      }

      // Uniqueness is a property of all elements the rule checks (spec 8, step 3.5).
      conditions.forEach(([key, c], i) => {
        if (key === "classification" || key === "partOf" || key === "material") return;
        const cc = normalize(c as ValueConstraint);
        if (!cc.unique) return;
        const groups = new Map<string, Element[]>();
        for (const el of checked) {
          const v = this.lookup(el, key);
          if (!v || isEmpty(v.value)) continue;
          const k = typeof v.value === "number" ? `n:${Number(v.value.toPrecision(12))}` : `${typeof v.value}:${String(v.value)}`;
          groups.set(k, [...(groups.get(k) ?? []), el]);
        }
        for (const group of groups.values()) {
          if (group.length < 2) continue;
          for (const el of group) {
            if (failedKeys.get(el.id)?.has(key)) continue; // one diagnostic per condition
            const v = this.lookup(el, key)!.value;
            const others = group.length - 1;
            found.push({
              el,
              cond: i,
              severity: this.elementSeverity(rule, severity, el) as Severity,
              key,
              failure: {
                problem: "duplicate",
                actual: v,
                message: this.m.duplicate(key, show(this.m, v), others),
              },
              expected: { unique: true },
            });
          }
        }
      });

      found.sort((a, b) => order.get(a.el.id)! - order.get(b.el.id)! || a.cond - b.cond);
      for (const f of found) {
        const name = f.el.attributes?.["Name"];
        const nameValue = name === undefined ? undefined : unwrap(name).value;
        const d: Diagnostic = {
          rule: rule.id,
          severity: f.severity,
          element: {
            id: f.el.id,
            class: f.el.class,
            ...(typeof nameValue === "string" && nameValue !== "" ? { name: nameValue } : {}),
          },
          subject: f.key,
          problem: f.failure.problem,
          ...(f.expected !== undefined ? { expected: f.expected } : {}),
          ...(f.failure.actual !== undefined ? { actual: f.failure.actual } : {}),
          message: req.message ?? f.failure.message,
          ...(req.source ? { source: req.source } : {}),
          fingerprint: fingerprint(rule.id, f.el.id, f.key),
        };
        diagnostics.push(d);
      }
      checkedByRule.set(rule.id, checked);
    }

    return {
      report: this.report(diagnostics, ruleResults, checkedByRule),
      warnings: this.warnings,
      fingerprints: [...new Set(diagnostics.map((d) => d.fingerprint))],
    };
  }

  private report(all: Diagnostic[], ruleResults: RuleResult[], checkedByRule: Map<string, Element[]>): CheckResult["report"] {
    const today = this.options.today ?? new Date().toISOString().slice(0, 10);
    const reported: Diagnostic[] = [];
    const suppressedDiags: Diagnostic[] = [];
    const suppressed: NonNullable<Report["suppressed"]> = [];
    const suppressedKeys = new Set<string>();

    for (const d of all) {
      const exception = this.project.exceptions.find(
        (e) => e.rule === d.rule && e.elements.includes(d.element.id) && (e.until === undefined || today <= e.until),
      );
      const by = exception ? "exception" : this.project.baseline.has(d.fingerprint) ? "baseline" : undefined;
      if (!by) {
        reported.push(d);
        continue;
      }
      suppressedDiags.push(d);
      const key = `${d.rule}\n${d.element.id}\n${by}`;
      if (suppressedKeys.has(key)) continue;
      suppressedKeys.add(key);
      suppressed.push({ rule: d.rule, element: d.element.id, by, ...(exception ? { reason: exception.reason } : {}) });
    }

    // Compliance (spec 9.2).
    const reportedBy = new Set(reported.map((d) => `${d.rule}\n${d.element.id}`));
    const suppressedBy = new Set(suppressedDiags.map((d) => `${d.rule}\n${d.element.id}`));
    const elementFailed = new Set(reported.map((d) => d.element.id));
    const checkedElements = new Set<string>();
    for (const r of ruleResults) {
      const checked = checkedByRule.get(r.id);
      if (!r.applied || !checked) continue;
      let passed = 0;
      let failed = 0;
      let supp = 0;
      for (const el of checked) {
        checkedElements.add(el.id);
        const key = `${r.id}\n${el.id}`;
        if (reportedBy.has(key)) failed++;
        else if (suppressedBy.has(key)) supp++;
        else passed++;
      }
      Object.assign(r, { checked: checked.length, passed, failed, suppressed: supp });
    }

    const classes: NonNullable<Report["classes"]> = [];
    const classIndex = new Map<string, { class: string; checked: number; passed: number }>();
    let elementsPassed = 0;
    for (const el of this.snapshot.elements) {
      if (!checkedElements.has(el.id)) continue;
      let entry = classIndex.get(el.class);
      if (!entry) {
        entry = { class: el.class, checked: 0, passed: 0 };
        classIndex.set(el.class, entry);
        classes.push(entry);
      }
      entry.checked++;
      if (!elementFailed.has(el.id)) {
        entry.passed++;
        elementsPassed++;
      }
    }

    const count = (s: Severity) => reported.filter((d) => d.severity === s).length;
    return {
      bimlint: "0.1",
      tool: TOOL,
      model: this.snapshot.model,
      context: this.project.context,
      profiles: this.project.profiles.map((p) => ({ id: p.id, version: p.version, prefix: p.prefix, ...(p.source ? { source: p.source } : {}) })),
      summary: {
        elements: this.snapshot.elements.length,
        elementsChecked: checkedElements.size,
        elementsPassed,
        rulesApplied: ruleResults.filter((r) => r.applied).length,
        rulesSkipped: ruleResults.filter((r) => !r.applied).length,
        errors: count("error"),
        warnings: count("warning"),
        infos: count("info"),
        suppressed: suppressed.length,
      },
      rules: ruleResults,
      classes,
      diagnostics: reported,
      suppressed,
    };
  }
}

/** The first 16 hex digits of SHA-256 of rule, element id and subject (spec 9.3). */
export function fingerprint(rule: string, elementId: string, subject: string | null): string {
  return sha256Hex(`${rule}\n${elementId}\n${subject ?? ""}`).slice(0, 16);
}

export function evaluate(project: Project, snapshot: Snapshot, options: EvaluateOptions = {}): CheckResult {
  return new Evaluator(project, snapshot, options).run();
}
