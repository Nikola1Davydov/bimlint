# Instructions for AI agents

- Read `docs/architecture.md` first: every change keeps to its four layers and five principles; a
  change that breaks one needs an ADR.
- Read `spec/v0.1/README.md` and `docs/adr/` before changing the format.
- A change to the format changes the specification, the schema (`schemas/v0.1/bimlint.schema.json`),
  the examples and, for a decision, an ADR — in the same change.
- Run `npm run validate` in `tools/validate` after every change to a document or schema. Files in a
  folder named `invalid` must be rejected; add one there for each rule the schema enforces.
- Expected reports (`*.report.json`) are computed by hand from the specification; when a change
  alters the result, recompute it and explain why in the commit message.
- English everywhere: code, comments, documents.
- Never add models or requirement documents of real projects.
