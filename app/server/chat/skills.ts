import {readdir, readFile} from 'node:fs/promises';
import path from 'node:path';
import type {Engine} from '../../shared/types.ts';
import {variantCommand, variantSkill} from '../../shared/variants.ts';

export type Skill = {name: string; description: string};

// Skills in <root>/.claude/skills/<dir>/SKILL.md, by frontmatter name/description. Dirs without SKILL.md are skipped.
export async function listSkills(root: string): Promise<Skill[]> {
  const dir = path.join(root, '.claude/skills');
  const out: Skill[] = [];
  for (const d of await readdir(dir).catch(() => [])) {
    const text = await readFile(path.join(dir, d, 'SKILL.md'), 'utf8').catch(() => null);
    if (text === null) continue;
    const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
    const field = (k: string) => (new RegExp(`^${k}:[ \\t]*(.*)$`, 'm').exec(fm)?.[1] ?? '').trim().replace(/^(["'])(.*)\1$/, '$2');
    out.push({name: field('name') || d, description: field('description')});
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** Codex has no slash skills: turn "/name rest" (name is a known skill) into an instruction to read the skill file. */
export function codexPrompt(prompt: string, names: string[]): string {
  const m = /^\/([\w-]+)(?:\s+([\s\S]*))?$/.exec(prompt);
  if (!m || !names.includes(m[1])) return prompt;
  return `Đọc .agents/skills/${m[1]}/SKILL.md và làm theo hướng dẫn trong đó. Yêu cầu: ${m[2] ?? ''}`.trimEnd();
}

export async function skillPrompt(root: string, engine: Engine, prompt: string): Promise<string> {
  // Claude can receive slash commands as plain text on streamed and resumed threads.
  if (variantCommand.test(prompt)) {
    const dir = engine === 'codex' ? '.agents' : '.claude';
    return `Đọc ${dir}/skills/${variantSkill}/SKILL.md và làm theo. ` + prompt.replace(variantCommand, '');
  }
  if (engine !== 'codex') return prompt;
  return codexPrompt(prompt, (await listSkills(root)).map(k => k.name));
}
