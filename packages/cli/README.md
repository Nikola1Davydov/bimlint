# bimlint

The command line of [Bimlint](https://github.com/Nikola1Davydov/bimlint#readme).

```bash
npx bimlint init                                 # writes bimlint.yaml: example requirements to adapt
npx bimlint export                               # Excel, IDS and Revit parameters from them
npx bimlint check model.ifc --html report.html   # checks an IFC model; open report.html in the browser
```

```text
bimlint init [-c bimlint.yaml] [--lang en|de]
bimlint export [-c bimlint.yaml] [-o bimlint-export] [--lang en|de] [--schema IFC4] [--shared-parameters <file>] [--force]
bimlint check <model.ifc | model.snapshot.json> [-c bimlint.yaml] [--phase LPH3] [--discipline ARC]
              [--lang en|de] [-f console|json|sarif] [-o report.json] [--sarif report.sarif] [--html report.html]
              [--write-baseline bimlint.baseline.json]
bimlint snapshot <model.ifc> [-o model.snapshot.json]
bimlint skills [install [--agent agents|claude] [--project | --dir <folder>] [--force]]
bimlint skills show <name> [-o name.md]
bimlint ids [-c bimlint.yaml] [--phase LPH3] [--discipline ARC] [--schema IFC4] [-o requirements.ids]
bimlint mapping --from-revit-export <psets.txt> [--shared-parameters <file>] [-c bimlint.yaml] [-o office.mapping.yaml]
```

`init` writes a `bimlint.yaml` to start with: the context (phase, discipline) and six requirements most
clients ask for (elements on a storey, walls load-bearing and external, door fire rating, unique space
numbers, no proxies). It never overwrites a file. Its first line points editors to the JSON Schema,
so VS Code with the YAML extension completes and checks the file.

`export` writes the requirements for everyone who does not read YAML: an Excel table, IDS 1.0 and, for the
properties they ask for, a Revit shared parameter file. The parameters are named `Set.Property`, the name
the Revit IFC export looks for in IFC's own sets; other sets also get `revit-property-sets.txt` for the
export settings. A parameter keeps its GUID between runs, projects and offices; `--shared-parameters`
takes the GUIDs of a file you already use (Autodesk's IFC parameters, your office's). Only requirements that apply in
the context become parameters. Quantities (`Qto_*`) and properties your mapping already finds do not.

`mapping --from-revit-export` turns the user-defined property set file of the Revit IFC export into a
mapping (spec 7.5): every property it writes, with the Revit parameter that fills it. With
`--shared-parameters` a shared parameter is written by its GUID, a built-in one (Mark, Type Mark,
Fire Rating, …) by its `BuiltInParameter` name, the rest by name, marked
`# confirm`. A property filled from several parameters keeps them all, tried in order. With a `bimlint.yaml` the properties
its requirements ask for come first, and those the file does not write are listed at the end.

`skills` lists the skills for AI assistants that come with the package (translate an AIA into a
profile, explain a report, write an office mapping), in the open Agent Skills format.
`skills install` copies them to `~/.agents/skills`, the shared folder of Codex, Cursor, Gemini CLI,
GitHub Copilot and others; `--agent claude` to `~/.claude/skills` for Claude Code; `--project` to
the project's folder; `--dir` anywhere. A reinstall replaces what an earlier install put there,
never a folder of the same name that it did not. `skills show <name>` prints one skill with its
references and scripts as a single Markdown document, for a chat assistant or a local model.

Exit codes: 0 no errors, 1 at least one error, 2 a configuration or usage error.

`--html <file>` writes the report as one HTML page for people who do not read JSON: the model and
the requirements it was checked against, the share of passing elements per rule, the findings with
their sources, the accepted problems and what the report claims. The page needs nothing else (no
fonts, scripts or images from elsewhere), opens offline and prints to PDF. With `--lang de` it is
in German.

`-f sarif` prints the report as SARIF 2.1.0 (spec 9.5), `--sarif <file>` writes it as well. Each
problem points at the line of the model file where the element is written, so an editor or GitHub
opens the IFC file at the element. Checking models in a repository with GitHub code scanning:

```yaml
- run: npx bimlint check models/building.ifc --sarif bimlint.sarif || true
- uses: github/codeql-action/upload-sarif@v3
  with:
    sarif_file: bimlint.sarif
    category: bimlint
```

`ids` writes the rules that apply in the context as IDS 1.0 for one IFC schema (spec 10). What IDS
cannot carry (`unique`, overrides, …) is listed on stderr as "not carried", never dropped silently.
