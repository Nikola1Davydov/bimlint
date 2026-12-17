# Architecture and guiding principles

Bimlint is **ESLint for BIM requirements**: the client's requirements become rules, a linter runs
them over the model, and the community collects ready profiles of clients. Every change to the
format or the engine must keep to the four layers and the five principles below. A change that
breaks one needs an ADR that says why.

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

## Principles

1. **Rules are simple JSON/YAML, with import and export to IDS.** IDS stays the transport to
   checking tools; nobody has to write it by hand. ([ADR-0001](adr/0001-format-yaml-json-schema.md),
   [ADR-0005](adr/0005-ids-for-exchange.md))
2. **The core does not know Revit.** It is a library that works on abstract "element → set of
   properties"; Revit is one adapter among others. ([ADR-0002](adr/0002-element-model.md))
3. **A client profile is a versioned file in a git repository.** Requirements change; a check with
   `client-x@2.1` records which version it was made against — the report lists every profile with
   its exact version. (spec [6](../spec/v0.1/README.md#6-profiles), [9](../spec/v0.1/README.md#9-report))
4. **Mapping is separate from rules.** An office writes its mapping once and uses it with every
   profile. ([ADR-0003](adr/0003-canonical-property-names.md))
5. **The report is understandable for people who do not do BIM.** "87 % of walls comply, 13 % lack
   a fire rating, here is the list": a report the office can hand to the client, which is one more
   reason to use it. (spec [9.2](../spec/v0.1/README.md#92-compliance))

## How to check a change against them

- Does a requirement now need to know a tool (a Revit category, a parameter GUID)? → it belongs in
  the mapping or an adapter, not in the rule core.
- Can the new construct be exported to IDS? If not, is it in the list of what IDS does not carry
  (spec [10](../spec/v0.1/README.md#10-ids)), and does the export report it?
- Can a result still be traced to the exact profile versions?
- Can the new information be shown as compliance in plain words, not only as a list of problems?
