import { basename, dirname } from "node:path";
import { loadSkillsFromDir } from "@earendil-works/pi-coding-agent";

/** A skill that was written but that pi's own parser cannot load. */
export interface SkillProblem {
  skill: string;
  message: string;
}

/**
 * Load the written skills with pi's own parser: a skill pi cannot read never shows up under
 * `/skill:`, no matter what the install reports. Diagnostics carry the file, so a bad frontmatter
 * names the skill it came from.
 */
export function verifySkills(skillsDir: string, expected: readonly string[]): SkillProblem[] {
  if (expected.length === 0) return [];
  const { skills, diagnostics } = loadSkillsFromDir({ dir: skillsDir, source: "package" });
  const loaded = new Set(skills.map((skill) => skill.name));
  const problems: SkillProblem[] = [];
  for (const name of expected) {
    if (!loaded.has(name)) problems.push({ skill: name, message: "pi did not load it" });
  }
  for (const diagnostic of diagnostics) {
    problems.push({
      skill: diagnostic.path ? basename(dirname(diagnostic.path)) : "unknown",
      message: diagnostic.message.trim(),
    });
  }
  return problems;
}
