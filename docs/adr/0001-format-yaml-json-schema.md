# ADR-0001: YAML for people, JSON for programs, JSON Schema as the contract

Status: accepted · 2026-12-17

## Context

Requirements are written by BIM coordinators and, more and more, by language models that read the
client's documents; they are reviewed by people in pull requests and signed off. Profiles are
downloaded from other people, so they must be safe to load. The format has to outlive any single
implementation and be readable from C#, TypeScript and Python.

## Decision

- The **data model** is defined by JSON Schema (draft 2020-12) in `schemas/`. The schema is the
  contract; the specification explains its meaning.
- People and models write **YAML**; programs write and exchange **JSON**. Every YAML document may be
  written as JSON.
- YAML is read as a strict subset: one document, no anchors, aliases, merge keys or tags, no
  duplicate keys.
- **Types come from the schema, not from YAML.** A plain scalar is text except `null`; the schema
  types configuration fields; literals in constraints are typed by the model value they are compared
  with. This removes YAML's implicit typing problems (`NO` read as false, `1.10` read as 1.1).
- Profiles and configuration are **data only**. Code that checks models (rules as plugins) is a
  separate, explicit extension point and is never loaded from a profile.

## Consequences

- Editors validate and complete the files from the schema without a plugin of our own.
- Every implementation needs a YAML loader that keeps scalars as text; common libraries allow it.
- Some YAML features people know (anchors to reuse a selector) are not available; reuse goes through
  profiles and `extends`.

## Alternatives considered

| Option | Why not |
| --- | --- |
| JSON / JSONC only | Unambiguous, but noisy for non-programmers; JSON has no comments. Kept as the machine form. |
| TOML | Deep lists of objects (requirements with selectors and conditions) read badly. |
| XML (as IDS) | Nobody writes it by hand; this is the gap IDS leaves. Kept for exchange (ADR-0005). |
| Configuration as code (`eslint.config.js`) | Running code from a downloaded profile is unsafe, coordinators do not write code, and code cannot be analysed or converted to IDS. |
| An own language (DSL) | Best to read, but needs a parser, an editor extension and documentation in every language, and models do not know it. May come later as another notation of the same data model. |
| CUE, Pkl, Jsonnet, KCL | Powerful composition, but niche, without good .NET support, and too much to learn for the audience. |
| Excel | Where coordinators work today, but no nesting, comments or reviewable diffs. Supported as import and export. |
