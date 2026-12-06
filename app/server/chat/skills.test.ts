import {mkdir, mkdtemp, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {codexPrompt, listSkills} from './skills.ts';

describe('listSkills', () => {
  it('reads frontmatter, skips dirs without SKILL.md, sorts by name', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'skills-'));
    const s = path.join(root, '.claude/skills');
    await mkdir(path.join(s, 'empty'), {recursive: true});
    await mkdir(path.join(s, 'zeta'), {recursive: true});
    await mkdir(path.join(s, 'alpha'), {recursive: true});
    await writeFile(path.join(s, 'zeta/SKILL.md'), '---\nname: zeta\ndescription: "Z thing: yes"\n---\nbody');
    await writeFile(path.join(s, 'alpha/SKILL.md'), '---\nname: alpha\ndescription: A thing\n---\nbody');
    expect(await listSkills(root)).toEqual([{name: 'alpha', description: 'A thing'}, {name: 'zeta', description: 'Z thing: yes'}]);
  });
  it('returns [] when there is no skills dir', async () => {
    expect(await listSkills(await mkdtemp(path.join(os.tmpdir(), 'skills-')))).toEqual([]);
  });
});

describe('codexPrompt', () => {
  const names = ['make-reel'];
  it('rewrites a leading known skill', () => {
    expect(codexPrompt('/make-reel abc', names)).toBe('Đọc .agents/skills/make-reel/SKILL.md và làm theo hướng dẫn trong đó. Yêu cầu: abc');
  });
  it('leaves other prompts alone', () => {
    expect(codexPrompt('hãy /make-reel', names)).toBe('hãy /make-reel');
    expect(codexPrompt('/unknown x', names)).toBe('/unknown x');
  });
});
