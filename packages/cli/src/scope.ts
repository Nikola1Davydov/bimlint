// The requirements of all phases and disciplines, or of one of them, for the exports.

import { ConfigError } from "@bimlint/core";
import type { Language, Project, Requirement, Rule } from "@bimlint/core";
import { ruleStates } from "./revit-files.js";

/** A phase, a discipline, both; what is not named is not narrowed. */
export interface Scope {
  phase?: string;
  discipline?: string;
}

const WORDS = { en: { applies: "Applies: ", from: "from ", to: "to " }, de: { applies: "Gilt: ", from: "ab ", to: "bis " } };

/** The phases of a requirement in words; "" when it applies in all. */
export function phaseWords(r: Requirement, language: Language): string {
  const p = r.when?.phase;
  if (p === undefined) return "";
  if (typeof p === "string") return p;
  if (Array.isArray(p)) return p.join(", ");
  const t = WORDS[language];
  return [p.from && t.from + p.from, p.to && t.to + p.to].filter(Boolean).join(" ");
}

export const disciplineWords = (r: Requirement): string => [r.when?.discipline ?? []].flat().join(", ");

/**
 * The project with only the requirements that apply in the scope, whatever its own context says. The
 * conditions are gone from them, so everything left applies; in a file that cannot say when a requirement
 * applies, such as IDS, its description does. An empty scope is all requirements.
 */
export function inScope(project: Project, scope: Scope, language: Language = "en"): Project {
  const context: Record<string, string> = {};
  if (scope.phase) context["phase"] = scope.phase;
  if (scope.discipline) context["discipline"] = scope.discipline;

  const open = (rule: Rule): Rule => {
    const { when, ...r } = rule.requirement;
    if (!when) return rule;
    const kept = {
      ...(scope.phase && when.phase !== undefined ? { phase: when.phase } : {}),
      ...(scope.discipline && when.discipline !== undefined ? { discipline: when.discipline } : {}),
    };
    return { ...rule, requirement: Object.keys(kept).length ? { ...r, when: kept } : r };
  };
  const states = ruleStates({ ...project, context, rules: project.rules.map(open) });
  const rules = project.rules
    .filter((rule) => !["phase", "discipline"].includes(states.get(rule.id)?.reason ?? ""))
    .map((rule): Rule => {
      const { when, ...r } = rule.requirement;
      if (!when) return rule;
      const words = WORDS[language].applies + [phaseWords(rule.requirement, language), disciplineWords(rule.requirement)].filter(Boolean).join("; ");
      return { ...rule, requirement: { ...r, description: r.description ? `${r.description.trim()} ${words}` : words } };
    });
  if (!rules.length && project.rules.length) {
    throw new ConfigError(`no requirement applies in ${Object.values(context).join(", ")}, so there is nothing to export`);
  }
  return { ...project, context, rules };
}
