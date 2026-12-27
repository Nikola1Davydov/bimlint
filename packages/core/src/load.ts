// Loading a project: the configuration, its profiles (recursively), requirements, mapping,
// exceptions and baseline (spec 6 and 7).

import { readDocument } from "./documents.js";
import { ConfigError } from "./errors.js";
import { projectFs } from "./fs.js";
import type { ProjectFs } from "./fs.js";
import type {
  BaselineDocument,
  ConfigDocument,
  ExceptionsDocument,
  ExtendsEntry,
  MappingDocument,
  PathList,
  PhaseScheme,
  ProfileDocument,
  Requirement,
  SeveritySetting,
  Selector,
  Source,
} from "./model.js";

export const LOCAL_PREFIX = "local";

/** A requirement as the engine runs it: with its rule id, profile and phase scheme. */
export interface Rule {
  id: string;
  requirement: Requirement;
  /** The profile id, or undefined for project requirements. */
  profile?: string;
  phaseScheme: PhaseScheme;
}

export interface LoadedProfile {
  id: string;
  version: string;
  prefix: string;
  source?: Source;
  path: string;
  /** The IFC schemas the profile is written for (`profile.ifc`). */
  ifc?: string[];
}

export interface Project {
  configPath: string;
  context: Record<string, string>;
  rules: Rule[];
  profiles: LoadedProfile[];
  severities: Record<string, SeveritySetting>;
  overrides: { for: Selector; rules: Record<string, SeveritySetting> }[];
  /** Canonical property -> other names it has in IFC exports. */
  aliases: Map<string, string[]>;
  /** Canonical properties the mapping finds in a Revit parameter. */
  revitMapped: Set<string>;
  exceptions: ExceptionsDocument["exceptions"];
  baseline: Set<string>;
}

function list(p: PathList | undefined): string[] {
  if (p === undefined) return [];
  return Array.isArray(p) ? p : [p];
}

function isPath(entry: string, fs: ProjectFs): boolean {
  return entry === "." || entry === ".." || entry.startsWith("./") || entry.startsWith("../") || entry.startsWith("/") || fs.isAbsolute(entry);
}

/** Expands a path relative to `base`; `*` matches within one folder (spec 6). */
export function expandGlob(base: string, pattern: string, fs?: ProjectFs): string[] {
  const files = projectFs(fs);
  const parts = pattern.split(/[\\/]/);
  let current = [files.isAbsolute(pattern) ? files.sep : base];
  for (const part of parts) {
    if (part === "" || part === ".") continue;
    const next: string[] = [];
    for (const dir of current) {
      if (!part.includes("*")) {
        next.push(files.join(dir, part));
        continue;
      }
      const re = new RegExp("^" + part.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/\\\\]*") + "$");
      if (!files.isDirectory(dir)) continue;
      for (const name of files.list(dir).sort()) if (re.test(name)) next.push(files.join(dir, name));
    }
    current = next;
  }
  return current;
}

function profileFile(path: string, fs: ProjectFs): string {
  if (fs.isDirectory(path)) {
    for (const name of ["profile.yaml", "profile.yml"]) {
      const file = fs.join(path, name);
      if (fs.exists(file)) return file;
    }
    throw new ConfigError(`${path}: no profile.yaml in this folder`);
  }
  return path;
}

export interface LoadOptions {
  /** Overrides keys of the configuration's context (command-line options). */
  context?: Record<string, string>;
  /** Where the project's files are read from; the disk in Node when not given. */
  fs?: ProjectFs;
  /** Only the requirements and severities: mappings, exceptions and the baseline are not read. */
  requirementsOnly?: boolean;
}

export function loadProject(configPath: string, options: LoadOptions = {}): Project {
  const fs = projectFs(options.fs);
  const dirname = (path: string) => fs.dirname(path);
  const resolve = (...parts: string[]) => fs.resolve(...parts);
  const read = <T>(path: string, type: Parameters<typeof readDocument>[1]) => readDocument<T>(path, type, fs);
  const configFile = resolve(configPath);
  const config = read<ConfigDocument>(configFile, "config");
  const base = dirname(configFile);

  const rules: Rule[] = [];
  const profiles: LoadedProfile[] = [];
  const prefixes = new Map<string, string>(); // prefix -> profile file
  const loaded = new Set<string>();

  const addRequirements = (reqs: Requirement[], prefix: string, origin: string, profile: string | undefined, scheme: PhaseScheme) => {
    for (const r of reqs) {
      const id = `${prefix}/${r.id}`;
      if (rules.some((x) => x.id === id)) throw new ConfigError(`${origin}: requirement ${r.id} is defined twice (rule ${id})`);
      checkRequirement(r, origin);
      rules.push({ id, requirement: r, ...(profile !== undefined ? { profile } : {}), phaseScheme: scheme });
    }
  };

  const loadRequirementFiles = (paths: string[], dir: string): { file: string; reqs: Requirement[] }[] => {
    const out: { file: string; reqs: Requirement[] }[] = [];
    for (const pattern of paths) {
      const files = expandGlob(dir, pattern, fs);
      if (files.length === 0) throw new ConfigError(`${dir}: include ${pattern} matches no file`);
      for (const file of files) {
        out.push({ file, reqs: read<{ requirements: Requirement[] }>(file, "requirements").requirements });
      }
    }
    return out;
  };

  const loadExtends = (entries: ExtendsEntry[] | undefined, from: string, chain: string[]) => {
    for (const entry of entries ?? []) {
      const ref = typeof entry === "string" ? entry : entry.profile;
      const as = typeof entry === "string" ? undefined : entry.as;
      if (!isPath(ref, fs)) {
        throw new ConfigError(`${from}: registry profiles (${ref}) are not supported yet; give a path such as ./profiles/client`);
      }
      loadProfile(profileFile(resolve(dirname(from), ref), fs), as, chain);
    }
  };

  const loadProfile = (file: string, as: string | undefined, chain: string[]) => {
    if (chain.includes(file)) throw new ConfigError(`${file}: extends forms a cycle (${[...chain, file].join(" -> ")})`);
    if (loaded.has(file)) return; // reached twice through extends: loaded once
    loaded.add(file);
    const doc = read<ProfileDocument>(file, "profile");
    // Profiles it builds on come first; their rules keep their own prefix.
    loadExtends(doc.extends, file, [...chain, file]);
    const prefix = as ?? doc.profile.prefix;
    if (prefix === LOCAL_PREFIX) throw new ConfigError(`${file}: the prefix "${LOCAL_PREFIX}" is reserved for project requirements`);
    const other = prefixes.get(prefix);
    if (other) throw new ConfigError(`${file}: prefix "${prefix}" is already used by ${other}`);
    prefixes.set(prefix, file);
    const scheme = doc.profile.phaseScheme ?? "hoai";
    profiles.push({
      id: doc.profile.id,
      version: doc.profile.version,
      prefix,
      ...(doc.profile.source ? { source: doc.profile.source } : {}),
      path: file,
      ...(doc.profile.ifc ? { ifc: doc.profile.ifc } : {}),
    });
    for (const { file: f, reqs } of loadRequirementFiles(list(doc.include), dirname(file))) {
      addRequirements(reqs, prefix, f, doc.profile.id, scheme);
    }
    addRequirements(doc.requirements ?? [], prefix, file, doc.profile.id, scheme);
  };

  loadExtends(config.extends, configFile, [configFile]);
  for (const { file, reqs } of loadRequirementFiles(list(config.include), base)) {
    addRequirements(reqs, LOCAL_PREFIX, file, undefined, "hoai");
  }
  addRequirements(config.requirements ?? [], LOCAL_PREFIX, configFile, undefined, "hoai");

  const ruleIds = new Set(rules.map((r) => r.id));
  const checkSettings = (settings: Record<string, SeveritySetting> | undefined, where: string) => {
    for (const key of Object.keys(settings ?? {})) {
      if (key.includes("*")) continue;
      if (!ruleIds.has(key)) throw new ConfigError(`${configFile}: ${where} names rule ${key}, which no profile defines`);
    }
  };
  checkSettings(config.rules, "rules");
  config.overrides?.forEach((o, i) => checkSettings(o.rules, `overrides[${i}]`));

  const aliases = new Map<string, string[]>();
  const revitMapped = new Set<string>();
  for (const path of options.requirementsOnly ? [] : list(config.mapping)) {
    const m = read<MappingDocument>(resolve(base, path), "mapping");
    for (const [canonical, names] of Object.entries(m.mapping.properties ?? {})) {
      if (names.revit) revitMapped.add(canonical);
      if (names.ifc) aliases.set(canonical, [...(aliases.get(canonical) ?? []), ...names.ifc]);
    }
  }

  const exceptions: ExceptionsDocument["exceptions"] = [];
  for (const path of options.requirementsOnly ? [] : list(config.exceptions)) {
    const file = resolve(base, path);
    for (const e of read<ExceptionsDocument>(file, "exceptions").exceptions) {
      if (!ruleIds.has(e.rule)) throw new ConfigError(`${file}: exception for rule ${e.rule}, which no profile defines`);
      exceptions.push(e);
    }
  }

  const baseline = new Set<string>(
    config.baseline && !options.requirementsOnly ? read<BaselineDocument>(resolve(base, config.baseline), "baseline").fingerprints : [],
  );

  return {
    configPath: configFile,
    context: { ...(config.context ?? {}), ...(options.context ?? {}) },
    rules,
    profiles,
    severities: config.rules ?? {},
    overrides: config.overrides ?? [],
    aliases,
    revitMapped,
    exceptions,
    baseline,
  };
}

/** Checks of a requirement that the schema cannot express. */
function checkRequirement(r: Requirement, file: string): void {
  for (const [key, c] of Object.entries(r.for.where ?? {})) {
    if (c && typeof c === "object" && !Array.isArray(c) && "unique" in c) {
      throw new ConfigError(`${file}: ${r.id}: unique belongs to require, not to for.where (${key})`);
    }
  }
}
