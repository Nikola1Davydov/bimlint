# Architecture and guiding principles

Bimlint is **ESLint for BIM requirements**: the client's requirements become rules, a linter runs
them over the model, and the community collects ready profiles of clients. The four layers and the
ideas below are the direction the format grows in. They are not a checklist: the examples in them
show the intent, not features that must exist.

```
┌──────────────────────────────────────────────┐
│ Profiles (like ESLint shareable configs)     │  "@de/db-netz", "@de/client-xyz", "office-default"
│   extends: base + own rules                  │  ← the community writes them for the clients
├──────────────────────────────────────────────┤
│ Mapping layer                                │  my parameter ↔ canonical name ↔ client's name
├──────────────────────────────────────────────┤
│ Rule core (small, compatible with IDS)       │  applicability + requirement + severity (+ fix, later)
├──────────────────────────────────────────────┤
│ Adapters                                     │  IFC | Revit | Archicad | Excel
└──────────────────────────────────────────────┘
```

| Layer | Where it is defined |
| --- | --- |
| Profiles | spec [6](../spec/v0.1/README.md#6-profiles) and [7](../spec/v0.1/README.md#7-configuration), [ADR-0004](adr/0004-config-and-profiles.md) |
| Mapping | spec [7.5](../spec/v0.1/README.md#75-mapping), [ADR-0003](adr/0003-canonical-property-names.md) |
| Rule core | spec [4](../spec/v0.1/README.md#4-requirements), [5](../spec/v0.1/README.md#5-values-and-comparison), [8](../spec/v0.1/README.md#8-evaluation), [ADR-0005](adr/0005-ids-for-exchange.md) |
| Adapters | spec [3](../spec/v0.1/README.md#3-model-snapshot), [ADR-0002](adr/0002-element-model.md) |

## Ideas

1. **Rules are simple JSON/YAML, with import and export to IDS.** IDS stays the transport to
   checking tools; nobody has to write it by hand. ([ADR-0001](adr/0001-format-yaml-json-schema.md),
   [ADR-0005](adr/0005-ids-for-exchange.md))
2. **The core does not know Revit.** It is a library that works on abstract "element → set of
   properties"; Revit is one adapter among others. ([ADR-0002](adr/0002-element-model.md))
3. **A client profile is a versioned file in a git repository.** Requirements change; it should be
   possible to say a model was checked against `client-x@2.1`. (spec [6](../spec/v0.1/README.md#6-profiles), [9](../spec/v0.1/README.md#9-report))
4. **Mapping is separate from rules.** An office writes its mapping once and uses it with every
   profile. ([ADR-0003](adr/0003-canonical-property-names.md))
5. **The report is understandable for people who do not do BIM.** Something like "87 % of walls comply,
   13 % lack a fire rating, here is the list": a report the office can hand to the client. (spec [9.2](../spec/v0.1/README.md#92-compliance))
