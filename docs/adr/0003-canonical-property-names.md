# ADR-0003: Requirements name properties as IFC does; mapping translates the rest

Status: accepted · 2026-12-17

## Context

The same property has many names: `FireRating` in `Pset_WallCommon`, `FW_Klasse` as a shared
parameter in one office, `Feuerwiderstand` in another, and a client-specific property set in the
client's AIA. A requirement must mean one thing everywhere, and a profile written for a client must
work for every office.

## Decision

- Requirements name a property as it appears in IFC: `PropertySet.Property` — a standard property
  set of buildingSMART or the property set the client defines. This is how clients write their
  attribute tables (AIA, BIM-Portal) and how checking tools see the delivered model.
- Attributes are written `@Name`; classifications and materials have their own keys.
- Everything else is **mapping**, kept outside requirements: an office maps its Revit parameters
  (name, GUID, type or instance) and its IFC export names to the canonical names once, and uses
  that mapping with every profile. One property may name several Revit parameters, tried in order,
  because categories keep the same information in different parameters (spec, 7.5).

## Consequences

- A profile is portable between offices; a mapping is portable between projects of an office.
- Mapping is a separate document that adapters and the engine read (spec, 7.5).
- Properties without an IFC home need a property set; the client's AIA usually names one.

## Alternatives considered

- **bSDD URIs as the only names.** Unambiguous, but hard to read and not yet used by most AIAs;
  may be accepted next to IFC names later (spec, open question 6).
- **Free names per profile.** Every profile would need its own mapping per office, which multiplies
  the work instead of removing it.
