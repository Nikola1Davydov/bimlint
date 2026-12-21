# Test models

Public IFC models to try Bimlint on, from small to large. None of them is in this repository: models
of real projects are never added here ([CONTRIBUTING](../CONTRIBUTING.md)). Check the terms of a
model before you use it for anything but a test.

Sizes, element counts and times were measured with Bimlint 0.2 on a Linux machine with 16 GB of
memory, checked against the [Bundesbau example](../examples/bundesbau) (`--lang de --html`).

## Models

| Model | Schema | Size | Elements | Terms | What it is good for |
| --- | --- | --- | --- | --- | --- |
| [Simple scene](https://github.com/buildingSMART/Sample-Test-Files/tree/main/IFC%204.0.2.1%20(IFC%204%20ADD2%20TC1)/Simple-Scene) (buildingSMART) | IFC4, IFC4X3 | < 1 MB each | few | CC BY 4.0 | the first run; architecture, structure, HVAC, infrastructure apart |
| [FZK-Haus, Institute](https://www.iai.kit.edu/ifc) (KIT, Karlsruhe) | IFC4 | 2.5–10 MB | hundreds | no terms stated: local tests only | German models with German names |
| [Duplex Apartment](https://github.com/buildingsmart-community/Community-Sample-Test-Files/tree/main/IFC%202.3.0.1%20(IFC%202x3)/Duplex%20Apartment) | IFC2X3 | 2–30 MB | ~300 (architecture) | CC BY 4.0 (repository terms) | architecture and MEP models of one building |
| [Esplanades](https://github.com/buildingsmart-community/Community-Sample-Test-Files/tree/main/IFC%202.3.0.1%20(IFC%202x3)/Esplanades) (Estonia) | IFC2X3 | 11.5 MB | | CC BY 4.0 | comes with the client's modelling requirements as a spreadsheet: a profile to write |
| [Medical-Dental Clinic](https://github.com/buildingsmart-community/Community-Sample-Test-Files/tree/main/IFC%202.3.0.1%20(IFC%202x3)/Medical-Dental%20Clinic) | IFC2X3 | 6–53 MB per discipline | 3 299 (architecture) | CC BY 4.0 (repository terms) | a real, redacted building; one model per discipline |
| [Chesapeake Bay Bridge-Tunnel](https://github.com/buildingsmart-community/Community-Sample-Test-Files/tree/main/IFC%204.3.2.0%20(IFC%204.3)/Chesapeake%20Bay%20Bridge-Tunnel%20IFC%20Model) | IFC4X3 | 25 MB | | repository terms | infrastructure, IFC 4.3 |
| [Schependomlaan](https://github.com/buildingsmart-community/Community-Sample-Test-Files/tree/main/IFC%202.3.0.1%20(IFC%202x3)/Schependomlaan) (Netherlands) | IFC2X3 | 47–62 MB, plus subcontractor models | | scientific and academic use | a real project: design, coordination and subcontractor models |
| [Molio](https://github.com/buildingsmart-community/Community-Sample-Test-Files/tree/main/IFC%202.3.0.1%20(IFC%202x3)/Molio) (Denmark) | IFC2X3 | 70 MB | | repository terms | comes with an IDS |
| [Sixty5 (S1), Eindhoven](https://github.com/buildingsmart-community/Community-Sample-Test-Files/tree/main/IFC%202.3.0.1%20(IFC%202x3)/SDK%20-%20S1) | IFC2X3 | **376 MB** | **16 395** | for study and research (dataset README) | the largest open model found; its README links the full design, engineering and coordination models |
| [Open IFC Model Repository](https://openifcmodel.cs.auckland.ac.nz/) (University of Auckland) | mixed | 4 KB to over 100 MB | | per model | a hundred more models of all kinds |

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
