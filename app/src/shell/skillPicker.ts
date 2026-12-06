export type SkillItem = {name: string; description: string};

/** The skills to offer while the input is just "/partial" (no space yet); null when the picker should be closed. */
export function matchSkills(text: string, skills: SkillItem[]): SkillItem[] | null {
  const m = /^\/([\w-]*)$/.exec(text);
  if (!m) return null;
  const q = m[1].toLowerCase();
  return skills.filter(k => k.name.toLowerCase().includes(q));
}
