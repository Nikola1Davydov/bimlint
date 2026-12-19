# ADR-0006: Say what a report claims, and test the engine against an independent IDS checker

Status: accepted · 2026-12-19

## Context

A green report is easy to over-read: it is about a snapshot, made by an adapter, checked against a
translation of a requirements document. Verified-software projects (Anthropic's Rattle, for
example) state their trusted base and the assumptions on their environment next to every claim.
A standard that clients rely on needs the same honesty. The engine is also tested only against
cases its own authors wrote; an implementation that shares no code with it would find what they
did not think of.

## Decision

- The specification says what a report claims and what it does not (spec 9.4): the snapshot is not
  the model, a rule that checked nothing says nothing, a profile is a translation, suppressed
  problems are still problems, one model cannot show history.
- Every rule that IDS can carry is cross-checked: the same IFC file is checked by Bimlint and, after
  `bimlint ids`, by ifctester (IfcOpenShell). Both must select and fail the same elements, or the
  difference is documented with its reason (`tools/ids-crosscheck`, spec 10). This runs in CI.
- Where the cross-check shows that IDS is closer to IFC than Bimlint, Bimlint follows: a part of an
  aggregate is `contained` where the aggregate is contained (spec 4.2). Where Bimlint is stricter on
  purpose (text of only white space is empty), the difference stays and is documented.

## Consequences

- The IDS export is tested by use, not only by schema validation.
- Python and IfcOpenShell become a test dependency (CI only; the engine stays TypeScript).
- Gaps in ifctester show up as documented differences; they are worth reporting upstream.

## Alternatives considered

- **Formal proofs of the engine.** Out of proportion for a rule checker whose largest risk is the
  adapter and the translation of requirements, not the evaluation procedure.
- **Only hand-written conformance cases.** They share the authors' blind spots; the first
  cross-check run found a containment rule they had missed.
