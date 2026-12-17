# Governance

Bimlint is a personal open-source project with one maintainer. This document says how decisions are
made, so that contributors know what to expect, and how that changes as the project grows.

## Roles

- **Maintainer**: merges changes, decides on the specification, publishes releases.
- **Profile maintainers** (once there are profiles from others): own the profiles they maintain;
  changes to a profile need their review.
- **Contributors**: everyone who opens an issue, a discussion or a pull request.

## Changing the specification

1. Open an issue that describes the problem with a real example (a requirement that cannot be
   written, a result that is wrong).
2. Discuss options in the issue.
3. The decision is written as an ADR in `docs/adr` and the specification, schemas and examples
   change in the same pull request.

Before 1.0 the format may change in any release. From 1.0 on it follows semantic versioning: a
document that is valid for 1.x stays valid for every later 1.y.

## Promises

- The format, the reference engine and the command line stay free and open source.
- No telemetry: models and results never leave the user's machine unless the user sends them.
- The name stays neutral, so that the project can be handed over to a community or a foundation.

## Later

When several people maintain the project regularly, this document will name a group of maintainers
and a voting rule for specification changes.
