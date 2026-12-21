# Test models

Public IFC models to try Bimlint on, from small to large. None of them is in this repository: models
of real projects are never added here ([CONTRIBUTING](../CONTRIBUTING.md)). Check the terms of a
model before you use it for anything but a test.

Validity, element counts and times were measured with Bimlint 0.2 on a Linux machine with 16 GB of
memory, checked against the [Bundesbau example](../examples/bundesbau) (`--lang de --html`).

## Valid models

These passed the IFC schema and its EXPRESS rules without a single issue (IfcOpenShell 0.9
`ifcopenshell.validate` with rules; the buildingSMART [validation service](https://validate.buildingsmart.org)
checks more, its normative rules among them). Findings: checked against the Bundesbau example.

| Model | Schema | Size | Elements | Terms | Bimlint | Good for |
| --- | --- | --- | --- | --- | --- | --- |
| [Gymzaal Amersfoort](https://github.com/buildingsmart-community/Community-Sample-Test-Files/tree/main/IFC%204.0.2.1%20(IFC%204)/Example%20project%20location) ("example project location") | IFC4 | 3 MB | 610 | CC BY 4.0 (repository terms) | 219 errors, 542 warnings, 0.6 s | a real sports hall, exported from Revit 2020 (Reference View): the closest to an office's model |
| [Duplex Apartment, architecture](https://github.com/buildingsmart-community/Community-Sample-Test-Files/tree/main/IFC%202.3.0.1%20(IFC%202x3)/Duplex%20Apartment) (`Duplex_A_20110907.ifc`) | IFC2X3 | 2.3 MB | 296 | CC BY 4.0 (repository terms) | 105 errors, 222 warnings, 0.6 s | a small house with spaces, doors and windows; the IFC2X3 warning |
| [Simple scene](https://github.com/buildingSMART/Sample-Test-Files/tree/main/IFC%204.0.2.1%20(IFC%204%20ADD2%20TC1)/Simple-Scene) (buildingSMART certification datasets) | IFC4, IFC4X3 (checked); IFC2X3 too | < 0.2 MB each | ~20 | CC BY 4.0 | 14 errors, 19 warnings (IFC4 architecture) | official reference; the same scene in three schemas and several disciplines |
| [Chesapeake Bay Bridge-Tunnel](https://github.com/buildingsmart-community/Community-Sample-Test-Files/tree/main/IFC%204.3.2.0%20(IFC%204.3)/Chesapeake%20Bay%20Bridge-Tunnel%20IFC%20Model) | IFC4X3 | 26 MB | 18 210 | repository terms | 851 errors, 851 warnings, 3.3 s | infrastructure, IFC 4.3, many elements |

[IFC 4.x specification models](https://github.com/buildingSMART/IFC4.3.x-sample-models) (buildingSMART,
CC BY-ND 4.0 once the specification is released) are validated by their repository: small models,
one IFC concept each, few properties. Good for the reader, not for requirements.

## More models

Not valid against the schema, as most models exported from practice. Bimlint reads them; what
matters for it are the properties, not the geometry.

| Model | Schema | Size | Elements | Terms | Issues found | Good for |
| --- | --- | --- | --- | --- | --- | --- |
| [Medical-Dental Clinic](https://github.com/buildingsmart-community/Community-Sample-Test-Files/tree/main/IFC%202.3.0.1%20(IFC%202x3)/Medical-Dental%20Clinic) | IFC2X3 | 6–53 MB per discipline | 3 299 (architecture) | CC BY 4.0 (repository terms) | 187 (architecture) | a real, redacted building; one model per discipline |
| [Esplanades](https://github.com/buildingsmart-community/Community-Sample-Test-Files/tree/main/IFC%202.3.0.1%20(IFC%202x3)/Esplanades) (Estonia) | IFC2X3 | 12 MB | 2 862 | CC BY 4.0 | 199 (all zero values in positive measures) | comes with the client's modelling requirements as a spreadsheet: a profile to write |
| [BIM Whale: BasicHouse, AdvancedProject](https://github.com/andrewisen/bim-whale-ifc-samples) | IFC2X3 | 42–50 MB | 177, 2 365 | MIT | 72, 305 | **with the Revit file and the user-defined property set file of its export**: `bimlint mapping --from-revit-export` on a real file |
| [Schependomlaan](https://github.com/buildingsmart-community/Community-Sample-Test-Files/tree/main/IFC%202.3.0.1%20(IFC%202x3)/Schependomlaan) (Netherlands) | IFC2X3 | 47–62 MB, plus subcontractor models | 3 822 (design) | scientific and academic use | 3 941 (negative lengths) | a real project: design, coordination and subcontractor models |
| [Molio](https://github.com/buildingsmart-community/Community-Sample-Test-Files/tree/main/IFC%202.3.0.1%20(IFC%202x3)/Molio) (Denmark) | IFC2X3 | 74 MB | 4 192 | repository terms | 8 527 | comes with an IDS |
| [Sixty5 (S1), Eindhoven](https://github.com/buildingsmart-community/Community-Sample-Test-Files/tree/main/IFC%202.3.0.1%20(IFC%202x3)/SDK%20-%20S1) | IFC2X3 | **376 MB** | **16 395** | for study and research (dataset README) | 73 (schema only, no rules) | the largest open model found; its README links the full design, engineering and coordination models |
| [FZK-Haus, Institute](https://www.iai.kit.edu/ifc) (KIT, Karlsruhe) | IFC4 | 2.5–10 MB | hundreds | no terms stated: local tests only | not checked | German models with German names |
| [Open IFC Model Repository](https://openifcmodel.cs.auckland.ac.nz/) (University of Auckland) | mixed | 4 KB to over 100 MB | | per model | not checked | a hundred more models of all kinds |

Large files in the buildingSMART community repository are stored with Git LFS: download them from
the file's page (the download button), or clone with Git LFS installed.

## How large Bimlint can go

| File | Elements | Command line | Sandbox (Chromium) |
| --- | --- | --- | --- |
| Clinic architecture, 13 MB | 3 299 | 1.2 s | 0.8 s to read |
| Sixty5, 376 MB | 16 395 | 24 s, peak memory 2.4 GB | 22 s |
| Sixty5 ×3, 1.1 GB (generated, below) | 49 185 | 80 s, peak memory 7.4 GB | 69 s |

The check itself takes about a second; nearly all of the time is reading the IFC. A model of 1 GB
needs about 8 GB of free memory. Node limits its own memory to a part of the machine's: if the
command line stops with "heap out of memory", give it more:

```bash
node --max-old-space-size=12000 node_modules/bimlint/dist/src/cli.js check model.ifc
```

(PowerShell: `$env:NODE_OPTIONS="--max-old-space-size=12000"`, then `npx bimlint check model.ifc`.)

## A model of any size

No open model of 1 GB with clear terms was found. [`tools/stress-ifc`](../tools/stress-ifc/make.mjs)
makes one from any IFC file by repeating its data with new entity numbers and new GlobalIds:

```bash
node tools/stress-ifc/make.mjs sixty5.ifc sixty5-1gb.ifc --size 1024
```

The result has one IfcProject per copy: good for testing speed and memory, not a valid model, and
not for anything else. Its findings are those of the source times the number of copies, plus the
duplicates that rules on unique values find between the copies.
