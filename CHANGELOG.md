# Changelog

All notable changes. Versions follow [Semantic Versioning](https://semver.org); the format version
(`bimlint: "0.1"`) is versioned separately in [spec](spec).

## 0.1.0 – unreleased

The first release of the format and its reference implementation.

### Format (spec v0.1)

- Requirements, profiles and project configuration in YAML, validated by JSON Schemas.
- Requirements by class, with `where` filters, attributes, properties, classifications, materials and
  spatial or aggregation membership (`partOf`).
- Constraints: `equals`, `in`, `pattern`, `min`/`max` (and exclusive), `minLength`/`maxLength`,
  `dataType`, `optional`, `prohibited`, `unique`; units in values (`900 mm`).
- Context (HOAI phase, discipline) with `when`, severities, per-element overrides, documented
  exceptions, a baseline, and stable fingerprints of problems.
- What a report claims and what it does not (spec 9.4).

### Packages

- `@bimlint/core`: the engine. Checks a snapshot against a project and writes the report as text,
  JSON or SARIF 2.1.0; exports the rules of a context as IDS 1.0 and lists what IDS cannot carry.
- `@bimlint/ifc`: reads IFC2X3, IFC4 and IFC4X3 files into a snapshot (web-ifc).
- `bimlint`: the command line: `init`, `check`, `snapshot`, `ids`.

### Verification

- The engine's verdicts are compared with ifctester (IfcOpenShell) through the IDS export, on
  generated edge cases and on the public buildingSMART Duplex and Medical-Dental models; every
  difference is either fixed or documented (`tools/ids-crosscheck`).

### Examples

- Getting started, an IFC example, and the federal BIM working aids (Bundesbau) as a profile.
