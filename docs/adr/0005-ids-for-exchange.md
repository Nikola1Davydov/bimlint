# ADR-0005: IDS is the exchange format, not the core model

Status: accepted · 2026-12-17

## Context

buildingSMART's IDS 1.0 is the standard for machine-readable information requirements, and checking
tools read it. It describes applicability and requirements per specification, but not project
phases, disciplines, severities, project decisions or the source of a requirement, and it is XML
that people do not write by hand.

## Decision

- Bimlint's own data model is the core. It covers what IDS covers for requirements on properties,
  attributes, classifications and materials, and adds context, severity, composition and mapping.
- Bimlint **exports** IDS for a context (the rules that apply in it) and **imports** IDS as
  requirements. What does not map is reported, never dropped silently.
- Bimlint presents itself as a readable way to write and run IDS-compatible requirements, not as a
  replacement for IDS.

## Consequences

- Checking tools (Solibri, BIMcollab, others) receive good IDS files from Bimlint profiles.
- Clients that already publish IDS can be turned into profiles by import.
- The core model can grow (relations, rules as code) without waiting for IDS, at the cost of features
  that do not export.

## Alternatives considered

- **IDS as the core model, YAML as its notation.** Would inherit IDS's gaps (no context, no
  severity) and tie every change to the IDS release cycle.
