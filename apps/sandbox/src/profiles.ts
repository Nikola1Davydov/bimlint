// The profiles the page offers without uploading anything: the YAML files of the repository.

import { INIT_CONFIG_DE } from "../../../packages/cli/src/init.ts";

export interface Project {
  /** The documents: path -> text, POSIX paths. */
  files: Record<string, string>;
  /** Path of bimlint.yaml among `files`. */
  config: string;
}

export interface BuiltInProfile {
  id: string;
  title: string;
  description: string;
  project: Project;
  /** Its bimlint.yaml needs no other file, so it is worth downloading on its own. */
  standalone: boolean;
}

const bundesbauFiles = import.meta.glob("../../../examples/bundesbau/profile/*.yaml", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

function under(folder: string, files: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(files).map(([path, text]) => [`${folder}/${path.split("/").pop()}`, text]));
}

export const BUILT_IN: BuiltInProfile[] = [
  {
    id: "einstieg",
    title: "Einstieg",
    description:
      "Sechs Grundanforderungen zu Wänden, Türen und Räumen. Zum Anpassen und Ergänzen.",
    project: { files: { "/einstieg/bimlint.yaml": INIT_CONFIG_DE }, config: "/einstieg/bimlint.yaml" },
    standalone: true,
  },
  {
    id: "bundesbau",
    title: "BIM für Bundesbauten (Beispiel)",
    description:
      "Aus den öffentlichen Arbeitshilfen von BIM für Bundesbauten, mit Quellenangabe. Inoffizielles Beispiel, kein Auftraggeberprofil.",
    project: {
      files: {
        ...under("/bundesbau/profile", bundesbauFiles),
        "/bundesbau/bimlint.yaml": 'bimlint: "0.1"\nextends:\n  - ./profile\ncontext:\n  phase: LPH3\n  discipline: ARC\n',
      },
      config: "/bundesbau/bimlint.yaml",
    },
    standalone: false,
  },
];

/** A project from files the user chose: the bimlint.yaml nearest to the top is the configuration. */
export function projectFromFiles(files: Record<string, string>): Project | string {
  const configs = Object.keys(files)
    .filter((p) => /(^|\/)bimlint\.ya?ml$/.test(p))
    .sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b));
  if (configs.length === 0) return "In den gewählten Dateien ist keine bimlint.yaml.";
  return { files, config: configs[0]! };
}
