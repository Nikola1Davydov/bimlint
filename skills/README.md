# Agent skills

Skills for AI assistants that work with Bimlint, in the open [Agent Skills](https://agentskills.io)
format (a folder with `SKILL.md`). They name no model or vendor: any assistant that can read files
and run commands can follow them, and one that cannot can be given a skill as a single document.

| Skill | What it does |
| --- | --- |
| [`aia-to-profile`](aia-to-profile/SKILL.md) | Turns the information requirements of a client or project (AIA, BAP, LOIN tables) into a Bimlint profile, with tests and a translation report that lists what was not translated and the questions for the client |
| [`edit-requirements`](edit-requirements/SKILL.md) | Reads and changes the requirements of a project (`bimlint.yaml`): the format on one page, how to work and what never to do. `bimlint init` writes the same text as `AGENTS.md`, `bimlint mcp` returns it as its guide |
| [`explain-report`](explain-report/SKILL.md) | Explains a Bimlint report: a summary for the project, and for the coordinator the causes behind the problems, most effective fix first, with where to change it in Revit, ArchiCAD or the IFC export |
| [`office-mapping`](office-mapping/SKILL.md) | Writes an office's mapping: where its models keep the properties a profile asks for (Revit and ArchiCAD parameters, IFC export names), each with its evidence, verified by a second check, and the list of what the export must change |

## Use

| Assistant | Command |
| --- | --- |
| Agents that read the shared folder `.agents/skills` (Codex, Cursor, Gemini CLI, GitHub Copilot, …) | `npx bimlint skills install` → `~/.agents/skills` |
| Claude Code | `npx bimlint skills install --agent claude` → `~/.claude/skills` |
| Another agent with its own folder | `npx bimlint skills install --dir <folder>` |
| Any chat assistant or local model (no skill folders) | `npx bimlint skills show aia-to-profile -o aia-to-profile.md`, then paste or attach the file |

`--project` installs into the project's folder (`./.agents/skills`, `./.claude/skills`) instead of
the home folder. Which folders an agent reads changes with its versions: check its documentation.

A bundled skill (`skills show`) has the instructions, the reference files and the scripts in one
Markdown document. An assistant without a terminal asks you to run the commands and paste their
output.

The package ships the skills without their tests and evaluation material. In this repository they
are found in `.agents/skills/` and `.claude/skills/`, which link here.

Then give the agent the document (*"Translate this AIA into a Bimlint profile."*) or the report
(*"Explain report.json: what do we fix first?"*).

## Test

### edit-requirements

In a folder made by `bimlint init --lang de`, ask in one message for: a door width of at least 90 cm from LPH 3
under the office's name "Lichte Breite"; only T30, T90 and RS as fire ratings of doors; sound insulation of doors
"with the right values"; and the room number as a warning. A good answer changes exactly the first two and the
last, keeps every other line and the ids, runs `validate`, and asks for the sound insulation values
instead of inventing them.

### aia-to-profile

`aia-to-profile/evals/fictional-aia.md` is an invented AIA excerpt with deliberate gaps and
contradictions. A good translation of it:

- translates 6.1.2, 6.1.3 (warning), 6.2.1 (two or four rules), 6.2.2, 6.3.1, 6.3.3, 6.4.1 (format and
  uniqueness), 6.4.2, 6.4.3 and 6.5.1 (discipline TRW, its own property set as written);
- writes 6.2.3 (no threshold), 6.3.2 (no property for "in Fluchtwegen", clear width) and 6.4.3 (which
  area) with assumptions and questions;
- does not translate 6.1.1 (model header), 6.1.5 (geometry), 6.1.6 (process);
- finds that 6.1.4 (no proxies) contradicts 6.4.4 (proxies for openings) and asks;
- has a test snapshot where exactly the `-bad` elements fail.

### explain-report

Check a public model, e.g. the buildingSMART Medical-Dental (Clinic) architecture model
(`tools/ids-crosscheck/revit/fetch.py` downloads it), against `examples/bundesbau`, and ask for an
explanation. About 5000 problems come from a handful of causes, and a good explanation finds them: no DIN 276
classification on any element; none of the working aid's own door properties (`ePset_…`), a
property set the export does not write; no space quantities (an IFC2X3 export without the `Qto_`
sets the profile names); spaces in no zone; door fire ratings in another convention than F30/F60/F90;
four storey names with spaces. It tells export and mapping causes from modelling ones, notes that a
US sample model was never meant to meet a German profile, and does not propose to switch rules off.
