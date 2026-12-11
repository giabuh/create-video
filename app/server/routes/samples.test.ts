import {mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {makeTestRoot} from '../testRoot.ts';
import {setup} from './testApp.ts';

const item = (group: string, name: string) => ({group, name, title: name, description: 'd', file: `${group}/${name}.mp4`});
const sb = (root: string, slug: string, body: unknown) => mkdir(path.join(root, 'projects', slug), {recursive: true}).then(() => writeFile(path.join(root, 'projects', slug, 'storyboard.json'), typeof body === 'string' ? body : JSON.stringify(body)));

describe('GET /api/samples', () => {
  it('missing index -> empty + missing', async () => {
    await makeTestRoot();
    expect(await (await setup().req('/api/samples')).json()).toEqual({items: [], missing: true});
  });
  it('malformed index -> 500 with error', async () => {
    const root = await makeTestRoot();
    await mkdir(path.join(root, 'samples'));
    await writeFile(path.join(root, 'samples/index.json'), '{nope');
    const r = await setup().req('/api/samples');
    expect(r.status).toBe(500);
    expect((await r.json() as {error: string}).error).toBeTruthy();
  });
  it('counts projects using transitions, anims and motion components; skips unreadable storyboards', async () => {
    const root = await makeTestRoot();
    await mkdir(path.join(root, 'samples'));
    await writeFile(path.join(root, 'samples/index.json'), JSON.stringify({items: [item('transition', 'cube'), item('anim', 'pop'), item('anim', 'blur'), item('motion', 'GiantText'), item('transition', 'fade')]}));
    await sb(root, 'p1', {scenes: [{id: 's1', transition: 'cube', mediaTransition: 'cube', motion: [{component: 'GiantText', enter: 'pop', exit: {type: 'pop'}}]}]});
    await sb(root, 'p2', {scenes: [{id: 's1', transition: 'cube', motion: [{component: 'X', enter: {type: 'blur', duration: 1}}]}], motion: [{component: 'GiantText'}]});
    await sb(root, 'p3', '{broken');
    const {items} = await (await setup().req('/api/samples')).json() as {items: {name: string; uses: number}[]};
    expect(Object.fromEntries(items.map(i => [i.name, i.uses]))).toEqual({cube: 2, pop: 1, blur: 1, GiantText: 2, fade: 0});
  });
});
