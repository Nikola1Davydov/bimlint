# bimlint

The command line of [Bimlint](https://github.com/Nikola1Davydov/bimlint#readme).

```bash
npx bimlint init && npx bimlint check model.ifc     # Node.js 22 or later
```

```text
bimlint init [-c bimlint.yaml]
bimlint check <model.ifc | model.snapshot.json> [-c bimlint.yaml] [--phase LPH3] [--discipline ARC]
              [-f console|json|sarif] [-o report.json] [--sarif report.sarif]
              [--write-baseline bimlint.baseline.json]
bimlint snapshot <model.ifc> [-o model.snapshot.json]
bimlint skills [install [--project | --dir <folder>] [--force]]
bimlint ids [-c bimlint.yaml] [--phase LPH3] [--discipline ARC] [--schema IFC4] [-o requirements.ids]
```

`init` writes a `bimlint.yaml` to start with: the context (phase, discipline) and six requirements most
clients ask for (elements on a storey, walls load-bearing and external, door fire rating, unique space
numbers, no proxies). It never overwrites a file. Its first line points editors to the JSON Schema,
so VS Code with the YAML extension completes and checks the file.

`skills` lists the skills for AI agents that come with the package (translate an AIA into a profile,
explain a report, write an office mapping); `skills install` copies them to `~/.claude/skills` for
Claude Code, `--project` to `./.claude/skills`, `--dir` to another agent's folder. A reinstall
replaces what an earlier install put there, never a folder of the same name that it did not.

Exit codes: 0 no errors, 1 at least one error, 2 a configuration or usage error.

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
