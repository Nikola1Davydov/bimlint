# Architecture decision records

Every decision that shapes the format or the engine is written down here before it is built.
A decision changes only through a new ADR that supersedes the old one.

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](0001-format-yaml-json-schema.md) | YAML for people, JSON for programs, JSON Schema as the contract | accepted |
| [0002](0002-element-model.md) | The engine sees a neutral snapshot of elements, never a tool | accepted |
| [0003](0003-canonical-property-names.md) | Requirements name properties as IFC does; mapping translates the rest | accepted |
| [0004](0004-config-and-profiles.md) | Configuration and profiles compose like ESLint | accepted |
| [0005](0005-ids-for-exchange.md) | IDS is the exchange format, not the core model | accepted |
| [0006](0006-claims-and-cross-check.md) | Say what a report claims; cross-check the engine against an independent IDS checker | accepted |

Template: context (what forces the decision), decision, consequences, alternatives considered.
