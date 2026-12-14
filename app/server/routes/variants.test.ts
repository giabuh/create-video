import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {expect, it} from 'vitest';
import {makeTestRoot} from '../testRoot.ts';
import {deleteRender} from '../publish.ts';
import {nextVersion} from '../versions.ts';
import {variantInstructions} from '../variants.ts';
import {setup} from './testApp.ts';

async function fixture() {
  const dir = await makeTestRoot();
  const {req} = setup();
  const get = async (slug = 'p1') => (await req('/api/projects/' + slug + '/variants')).json();
  const change = (json: object, slug = 'p1') => req('/api/projects/' + slug + '/variants', {method: 'POST', json});
  return {dir, req, get, change};
}

it('opens a legacy project without migration and isolates a new variant from its original', async () => {
  const {dir, req, get, change} = await fixture();
  const path = dir + '/projects/p1/';
  await writeFile(
    path + 'script.json',
    JSON.stringify({version: 1, status: 'approved', approved: {hash: 'x'}, brief: {promise: 'A'}, beats: [{text: 'old'}]}),
  );
  await writeFile(path + 'reel-v3.mp4', 'video');
  const original = await readFile(path + 'storyboard.json', 'utf8');
  expect(await get()).toMatchObject({root: 'p1', revision: 0, variants: [{slug: 'p1', name: 'Bản gốc'}]});
  const result = await change({action: 'create', mode: 'creative', name: 'B', pageIds: [], revision: 0});
  expect(result.status).toBe(201);
  const {slug} = await result.json();
  expect((await get(slug)).variants.map((v: {slug: string}) => v.slug)).toEqual(['p1', slug]);
  expect(await (await req('/api/projects/' + slug)).json()).toMatchObject({storyboard: {data: {scenes: []}}, versions: []});
  expect(JSON.parse(await readFile(dir + '/projects/' + slug + '/script.json', 'utf8'))).toEqual({
    version: 1,
    status: 'brief',
    brief: {promise: 'A'},
  });
  expect(await (await req('/api/projects')).json()).toHaveLength(1);
  expect(await readFile(path + 'storyboard.json', 'utf8')).toBe(original);
  expect((await req('/api/projects/p1', {method: 'DELETE'})).status).toBe(409);
});

it('shares a video, then splits only the chosen Page with its own editable source and unapproved script', async () => {
  const {dir, req, get, change} = await fixture();
  await writeFile(
    dir + '/brands/demo/brand.json',
    JSON.stringify({
      pages: [
        {id: 'a', name: 'Page A'},
        {id: 'b', name: 'Page B', logo: 'target.png', phone: '1234'},
      ],
    }),
  );
  await writeFile(dir + '/brands/demo/facts.md', '- Zalo 1234 — `status: đã xác nhận`');
  const source = dir + '/studio/src/videos/p1';
  await mkdir(source, {recursive: true});
  await writeFile(source + '/index.ts', 'export const name="p1/Card"');
  await writeFile(
    dir + '/projects/p1/storyboard.json',
    JSON.stringify({cta: {phone: '0000'}, scenes: [{id: 's1', caption: 'group1/intro', motion: [{component: 'p1/Card'}]}]}),
  );
  await writeFile(
    dir + '/projects/p1/script.json',
    JSON.stringify({version: 1, status: 'approved', approved: {hash: 'x'}, beats: [{text: 'first'}]}),
  );
  expect((await change({action: 'assign', pageIds: ['bad'], revision: 0})).status).toBe(400);
  expect((await change({action: 'assign', pageIds: ['a', 'b'], revision: 0})).status).toBe(200);
  expect((await change({action: 'assign', pageIds: [], revision: 0})).status).toBe(409);
  const r = await change({action: 'split', pageIds: ['b'], revision: 1, name: 'Riêng', mode: 'quick'});
  expect(r.status).toBe(201);
  const {slug} = await r.json();
  expect((await get()).variants).toMatchObject([{pageIds: ['a']}, {pageIds: ['b']}]);
  const detail = await (await req('/api/projects/' + slug)).json();
  expect(detail.storyboard.data).toMatchObject({pageLogo: 'target.png', cta: {phone: '1234'}});
  expect(detail.storyboard.data.scenes[0].caption).toBe('group1/intro');
  expect(detail.storyboard.data.scenes[0].motion[0].component).toBe(slug + '/Card');
  expect(await readFile(dir + '/studio/src/videos/' + slug + '/index.ts', 'utf8')).toContain(slug + '/Card');
  const script = JSON.parse(await readFile(dir + '/projects/' + slug + '/script.json', 'utf8'));
  expect(script.status).toBe('writing');
  expect(script.approved).toBeUndefined();
  expect(script.beats[0].text).toBe('first');
});

it('keeps logos and confirmed phone numbers separate in a batch of quick copies', async () => {
  const {dir, change} = await fixture();
  const pages = [
    {id: 'a', name: 'Page A', logo: 'a.png', phone: '1234'},
    {id: 'b', name: 'Page B', logo: 'b.png'},
  ];
  await writeFile(dir + '/brands/demo/brand.json', JSON.stringify({pages}));
  await writeFile(dir + '/brands/demo/facts.md', '- Zalo 1234 — status: đã xác nhận');
  await writeFile(dir + '/projects/p1/storyboard.json', JSON.stringify({cta: {phone: '0000'}, scenes: []}));
  const result = await change({action: 'create', mode: 'quick', name: 'B', pageIds: ['a', 'b'], separate: true, revision: 0});
  expect(result.status).toBe(201);
  const {slugs} = await result.json();
  const drafts = await Promise.all(
    slugs.map(async (slug: string) => JSON.parse(await readFile(dir + '/projects/' + slug + '/storyboard.json', 'utf8'))),
  );
  expect(drafts).toMatchObject([
    {pageLogo: 'a.png', cta: {phone: '1234'}},
    {pageLogo: 'b.png', cta: {phone: '0000'}},
  ]);
});

it('records individual Facebook publications by render and Page without assigning later exports', async () => {
  const {dir, get, change} = await fixture();
  await writeFile(
    dir + '/brands/demo/brand.json',
    JSON.stringify({
      pages: [
        {id: 'a', name: 'First'},
        {id: 'b', name: 'Second'},
      ],
    }),
  );
  await writeFile(dir + '/projects/p1/reel-v3.mp4', 'video');
  await change({action: 'assign', pageIds: ['a', 'b'], revision: 0});
  const post = {
    action: 'post',
    pageIds: ['a'],
    date: '2026-12-13',
    version: 'reel-v3',
    url: 'https://www.facebook.com/page/posts/123',
    revision: 1,
  };
  expect((await change({...post, url: 'javascript:alert(1)'})).status).toBe(400);
  expect((await change({...post, version: 'reel-v2'})).status).toBe(400);
  expect((await change({...post, date: '2026-02-30'})).status).toBe(400);
  expect((await change(post)).status).toBe(200);
  await deleteRender('p1', 'reel-v3', {drive: false});
  expect((await nextVersion('p1')).name).toBe('reel-v4');
  await writeFile(dir + '/projects/p1/reel-v4.mp4', 'new');
  expect((await get()).posts).toEqual([
    {slug: 'p1', pageName: 'First', pageId: 'a', date: post.date, url: post.url, version: 'reel-v3'},
  ]);
});

it('plans one new script per selected Page in the same project', async () => {
  const {dir, req, get} = await fixture();
  await writeFile(
    dir + '/brands/demo/brand.json',
    JSON.stringify({pages: ['a', 'b', 'c', 'd'].map((id) => ({id, name: 'Page ' + id}))}),
  );
  const create = (pageIds: string[]) => req('/api/projects', {method: 'POST', json: {name: 'test', brand: 'demo', pageIds}});
  expect((await create(['bad'])).status).toBe(400);
  expect((await create(['a', 'b', 'c', 'd'])).status).toBe(201);
  const group = await get('test');
  expect(group.variants).toMatchObject([{pageIds: ['a']}, {pageIds: ['b'], mode: 'creative'}, {pageIds: ['c']}, {pageIds: ['d']}]);
  expect(await (await req('/api/projects')).json()).toHaveLength(2);
});

it('keeps the group and chat accessible while another script is broken', async () => {
  const {dir, get, change} = await fixture();
  const {slug} = await (await change({action: 'create', mode: 'creative', name: 'B', pageIds: [], revision: 0})).json();
  await writeFile(dir + '/projects/' + slug + '/script.json', '{');
  expect((await get()).variants[1].status).toBe('broken');
  expect(await variantInstructions('p1', false)).toContain('projects/p1');
});

it('does not insert an unconfirmed Page contact into the storyboard', async () => {
  const {dir, change} = await fixture();
  await writeFile(dir + '/brands/demo/brand.json', JSON.stringify({pages: [{id: 'a', name: 'A', phone: '1234'}]}));
  await writeFile(dir + '/brands/demo/facts.md', '- Zalo 1234 — `status: chưa xác nhận`');
  await writeFile(dir + '/projects/p1/storyboard.json', JSON.stringify({cta: {phone: '0000'}, scenes: []}));
  const {slug} = await (await change({action: 'create', mode: 'quick', name: 'B', pageIds: ['a'], revision: 0})).json();
  expect(JSON.parse(await readFile(dir + '/projects/' + slug + '/storyboard.json', 'utf8')).cta.phone).toBe('0000');
});

it('rejects an outdated source selection without creating or moving a variant', async () => {
  const {dir, get, change} = await fixture();
  const {sourceRevision} = (await get()).variants[0];
  await writeFile(dir + '/projects/p1/script.json', JSON.stringify({version: 1, status: 'writing'}));
  const result = await change({action: 'create', mode: 'quick', name: 'B', pageIds: [], revision: 0, sourceRevision});
  expect(result.status).toBe(409);
  expect((await get()).variants).toHaveLength(1);
});

it('starts a fresh direction from the destination audience without recycling the source pitch', async () => {
  const {dir, change} = await fixture();
  await writeFile(dir + '/brands/demo/brand.json', JSON.stringify({pages: [{id: 'a', name: 'A', audience: 'New audience'}]}));
  await writeFile(
    dir + '/projects/p1/script.json',
    JSON.stringify({
      version: 1,
      status: 'approved',
      kind: 'ad',
      brief: {audience: 'Old audience', promise: 'Old pitch'},
      beats: [{text: 'Old beat'}],
    }),
  );
  const {slug} = await (await change({action: 'create', mode: 'fresh', name: 'B', pageIds: ['a'], revision: 0})).json();
  const script = JSON.parse(await readFile(dir + '/projects/' + slug + '/script.json', 'utf8'));
  expect(script).toEqual({version: 1, status: 'brief', kind: 'ad', brief: {audience: 'New audience'}});
});
