# Strategy

Bimlint aims to be the way information requirements are written, shared and checked: a client
publishes its requirements as a Bimlint profile, and every office checks its models against them
before delivery. It gets there by being useful to one BIM coordinator on day one, not by asking
anyone to adopt a standard.

## The problem

- Clients write requirements (AIA, BAP, attribute tables) as PDF and Excel; each client differently.
- On every project a coordinator translates them by hand into parameters, filters and checks.
- The same client's requirements are worked out again by every office that works for it.
- Problems are found late: at delivery, in the client's checking tool.

Earlier standards (IFC, COBie, ISO 19650) describe everything at once and arrive as documents, not
tools; the office pays for formalising requirements, the client gets the benefit. IDS is the right
step but is XML for machines, with no profiles, no context and no mapping around it.

## What worked elsewhere

| Field | What happened | Lesson |
| --- | --- | --- |
| Trading (FIX protocol) | A small message standard between firms; inside, everyone kept their systems | Standardise the boundary, not the inside |
| Shipping (the container) | The box was standardised, not the cargo | Same |
| Retail (UPC barcode) | Faster checkouts for the shop on day one | Value for the first adopter, before any network |
| Health (HL7 v3 → FHIR) | A complete model was hardly implemented; small resources with profiles spread | Small core, local needs as profiles |
| Source code (ESLint, Prettier) | Shareable configurations, rules with ids, opinionated defaults | The model this project copies |
| TypeScript (DefinitelyTyped) | The community typed other people's libraries without asking them | Describe the clients' requirements for them |

## Principles

1. **Value, not standard.** A coordinator gets a report on their model on day one.
2. **Ally of IDS.** Export and import IDS; never present Bimlint as a replacement.
3. **Specification apart from implementation.** JSON Schemas and conformance cases, so that others
   can implement the format.
4. **Data, not code.** Profiles and configurations are safe to download.
5. **Offline and private.** No telemetry; models stay on the user's machine.
6. **Small core, everything else in profiles.**
7. **Opinionated defaults.** Subtypes included, units mandatory, readable output.

## Audiences

| Audience | Pain | Message | First thing they get |
| --- | --- | --- | --- |
| BIM coordinators in offices | Translate every AIA by hand | "Check your model against the client's AIA, in minutes, free, offline" | A ready profile and a report |
| BIM developers | Everyone writes their own parameter checks | "ESLint for BIM: rules, profiles, CI, SARIF" | Specification, CLI, rule API |
| Clients' BIM managers | Models do not meet the AIA, and they learn it late | "Publish your AIA so that contractors check themselves" | Import from Excel, a report to refer to in contracts |
| Software vendors, open-source BIM | — | "Open format, MIT, conformance tests" | Specification and tests |

Not said: "a new standard", "replaces IDS", "replaces Solibri".

## Market: Germany first

Requirements are most formalised there (AIA, BAP, HOAI phases), public clients publish templates
(BIM Deutschland, BIM-Portal des Bundes), and free, offline, open-source tools pass IT and
procurement easily. The first profile describes the public Muster-AIA templates of BIM Deutschland.
Code and specification are in English; outreach and first profiles in German.

## Names

- **Bimlint** is the standard: format, specification, engine, command line, profiles. It is the name
  clients write into their requirements, so it is neutral and says what it does.
- **Pijamka** is the application for coordinators built on Bimlint: browser sandbox, interface,
  Revit window. It has a character and a mascot; it does not appear in clients' documents.

## Profiles and the catalogue

Profiles live in a public repository, one folder per profile, with metadata, requirement files and
test models. A catalogue page per profile shows the issuer, the source document and its edition, the
profile version, its **status** (`community`, `verified`, `official`), its coverage of the source
document, and a button to check a model in the sandbox. `official` is how a profile moves from the
community to the client.

## Roadmap

Each version opens only after its gate: real users, not dates.

| Version | Content | Gate to the next |
| --- | --- | --- |
| 0.1 Check | Specification, schemas, engine, CLI with console/JSON/SARIF output, baseline, IFC adapter, Muster-AIA profile | 3 partner offices checked a real model and found real problems |
| 0.2 Exchange | IDS import and export, BCF, HTML report, Excel import, browser sandbox | Public announcement: sandbox works, demo video, partner quotes |
| 0.3 Revit and ecosystem | Revit adapter with fixes, rules as code, MCP server, profile repository open | The first profile written by someone else |
| 1.0 Standard | Stable specification, conformance tests, profile registry | A client refers to a Bimlint profile in its AIA |

## Launch

1. **Quiet open development** (0.1): public repository, specification, ADRs; no announcement.
2. **Design partners** (with 0.1): three to five offices; real requirements and models, locally.
3. **Announcement** (after the 0.2 gate): demo video, LinkedIn in German, article, sandbox link;
   OSArch and Revit Forum the same day.
4. **Community** (0.3 on): talks (BIM World Munich, BILT Europe, BIM-Stammtische, buildingSMART
   Deutschland), profiles from others, a post for every new profile.

## Measures

| Measure | Signal |
| --- | --- |
| Profiles written by others | The network effect has started — the main measure |
| Offices that check regularly | Day-one value is real |
| A client publishes or refers to a profile | The standard is becoming de facto |
| An independent implementation or integration | The format outlives its author |

## Risks

| Risk | Answer |
| --- | --- |
| Too much work for one person | Gates instead of dates; everything outside 0.1 waits |
| No value without ready profiles | Muster-AIA profile in 0.1, Excel import in 0.2 |
| buildingSMART or vendors see a competitor | Position as a readable way to IDS; early contact with the IDS group |
| Conservative market | Design partners, reports for clients, sandbox without installation |
| Copyright of requirement documents | Profiles describe requirements and point to sections; they never copy text |
