# bimlint

The command line of [Bimlint](https://github.com/Nikola1Davydov/bimlint#readme).

```bash
npx bimlint init                                 # writes bimlint.yaml: example requirements to adapt
npx bimlint validate                             # is the file itself right?
npx bimlint export                               # Excel, IDS and Revit parameters from them
npx bimlint check model.ifc --html report.html   # checks an IFC model; open report.html in the browser
```

```text
bimlint init [-c bimlint.yaml] [--lang en|de]
bimlint validate [-c bimlint.yaml] [--phase LPH3] [--discipline ARC] [-f console|json]
bimlint agents [-c bimlint.yaml] [--force]
bimlint mcp [-c bimlint.yaml] [--lang en|de]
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
so VS Code with the YAML extension completes and checks the file. Beside it `init` puts `AGENTS.md`, the
instructions AI agents read by themselves, and a `CLAUDE.md` that points to it.

`validate` checks the requirements without a model: the structure, with file and line of every problem, and
what the structure cannot show (a class or data type IFC does not have, a phase that does not exist, a
pattern or unit that cannot be read, bounds no value fits). Exit code 0 or 2. `-f json` prints
`{ valid, requirements, revitParameters, problems: [{ severity, file, line, rule, message, text }] }`.
Problems in the structure have `file` and `line`, the others `rule`.

`agents` writes `AGENTS.md` and `CLAUDE.md` for a project that has none, or refreshes them after an update.
A file you wrote or took over (without the first line "Written by bimlint") is left alone.

`mcp` is a [Model Context Protocol](https://modelcontextprotocol.io) server over stdin and stdout, for AI
apps that cannot run commands. It works on the one `bimlint.yaml` it was started with:

```json
{ "mcpServers": { "bimlint": { "command": "npx", "args": ["-y", "bimlint", "mcp", "-c", "/path/to/project/bimlint.yaml"] } } }
```

Its tools read the requirements, add, change or remove one (a change that is not valid is refused and the
file stays as it was; comments and other requirements are kept), validate, export, and check an IFC file.
What the tools return goes to the AI app and its provider, element names of a checked model included.
An agent that can edit files and run commands needs only `AGENTS.md`.

`export` writes the requirements for everyone who does not read YAML: an Excel table, IDS 1.0 and, for the
properties they ask for, a Revit shared parameter file. The parameters are named `Set.Property`, the name
the Revit IFC export looks for in IFC's own sets; other sets also get `revit-property-sets.txt` for the
export settings. A parameter keeps its GUID between runs, projects and offices; `--shared-parameters`
takes the GUIDs of a file you already use (Autodesk's IFC parameters, your office's). The files hold the requirements
of all phases and disciplines; `--phase` and `--discipline` narrow them. Quantities (`Qto_*`) and properties your mapping already finds do not.

`mapping --from-revit-export` turns the user-defined property set file of the Revit IFC export into a
mapping (spec 7.5): every property it writes, with the Revit parameter that fills it. With
`--shared-parameters` a shared parameter is written by its GUID, a built-in one (Mark, Type Mark,
Fire Rating, …) by its `BuiltInParameter` name, the rest by name, marked
`# confirm`. A property filled from several parameters keeps them all, tried in order. With a `bimlint.yaml` the properties
its requirements ask for come first, and those the file does not write are listed at the end.

`skills` lists the skills for AI assistants that come with the package (change requirements, translate an AIA into a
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
