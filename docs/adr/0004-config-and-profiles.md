# ADR-0004: Configuration and profiles compose like ESLint

Status: accepted · 2026-12-17

## Context

A project is checked against the client's requirements, the office's own standard and decisions
made in the project ("agreed with the client: a warning only", "temporary walls are exempt"). Linters
for source code solved the same composition problem, and ESLint's model is well understood: shared
configurations, rules with ids, severities, overrides and suppressions.

## Decision

- A **profile** is a versioned set of requirements with a short `prefix`; its rules are
  `prefix/requirement-id`.
- A **configuration** (`bimlint.yaml`) `extends` profiles, sets the **context** (phase, discipline),
  changes severities in `rules`, narrows them per element with `overrides`, and adds project
  requirements (`local/…`).
- Severity is decided in a fixed order: requirement, `rules`, `overrides`; `off` switches a rule off.
- **Context** replaces ESLint's environments: requirements say `when` they apply, and the project
  says where it stands.
- **Exceptions** (element, rule, reason) and a **baseline** (fingerprints of known problems) suppress
  diagnostics outside the model; suppressed diagnostics stay visible in the report.

## Consequences

- One client profile serves every office; the office standard is one more profile.
- Adopting Bimlint on a running project is possible with a baseline.
- Rule ids are part of a profile's public interface; renaming a requirement is a major version.

## Alternatives considered

- **Copy and edit the client's rules per project.** What happens today with spreadsheets; changes of
  the client's AIA never reach the projects.
- **Exceptions stored in the model** (a parameter "ignore rule X"). Pollutes the model, cannot be
  reviewed, and is lost on export.
