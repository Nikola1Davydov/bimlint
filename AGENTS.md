# Instructions for AI agents

- Read `docs/architecture.md` first: the four layers and the ideas the format follows.
- Read `spec/v0.1/README.md` and `docs/adr/` before changing the format.
- A change to the format changes the specification, the schema (`schemas/v0.1/bimlint.schema.json`),
  the examples and, for a decision, an ADR — in the same change.
- Run `npm run validate` in `tools/validate` after every change to a document or schema. Files in a
  folder named `invalid` must be rejected; add one there for each rule the schema enforces.
- Run `npm test` at the root after every change to the code: it builds and tests every package.
- After a change to the engine, the IDS export or the IFC adapter, run the IDS cross-check
  (`tools/ids-crosscheck/README.md`). A new difference is fixed or documented with its reason.
- `packages/core` knows no file format of any tool; adapters (`packages/ifc`, later Revit) produce
  snapshots. Never make the core depend on an adapter.
- Expected reports (`*.report.json`) are the conformance cases: `npm test` checks
  that the engine produces them exactly. When a change alters a result, verify the new result by hand
  against the specification before you update the file, and explain why in the commit message.
- The engine follows the specification, not the other way round: where the specification is silent,
  decide, write the rule into the specification, and add a test.
- English everywhere: code, comments, documents.
- Never add models or requirement documents of real projects.
