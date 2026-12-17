# ADR-0002: The engine sees a neutral snapshot of elements, never a tool

Status: accepted · 2026-12-17

## Context

Requirements must give the same result whether the model comes from an IFC file, an open Revit
document or another tool. Each source names and stores things differently: Revit has categories,
shared parameters, type and instance parameters and internal units; IFC has classes, property sets
and project units.

## Decision

- An **adapter** turns a model into a **snapshot**: a flat list of elements with `id`, `class`,
  `predefinedType`, `attributes`, `properties`, `classifications`, `materials` and `containedIn`
  (spec, section 3). The engine reads only snapshots.
- The element's class is its **IFC class**, also for authoring tools: IFC is the one classification
  of element kinds that every tool can export to.
- Properties are **effective**: the adapter merges type values under instance values. Requirements
  do not care where a value is stored; `origin` keeps it for people and for fixes.
- Values are normalised to **SI units** by the adapter, so the engine never handles project units.
- The snapshot is a document with a schema, so it can be saved, diffed and used as a test fixture.

## Consequences

- The engine can be tested without IFC files or Revit: snapshots are the fixtures.
- Adapters carry the hard work (units, type/instance, IFC class of a Revit category); they are
  separate components and can be written in other languages.
- Geometry is not part of the snapshot in 0.1; geometric requirements wait for rules as code.

## Alternatives considered

- **Engine reads IFC directly.** Ties the engine to one source and one library; Revit models would
  need an IFC export first.
- **Tool-specific requirements.** A Revit-only rule set would bring back the fragmentation this
  project is meant to remove.
