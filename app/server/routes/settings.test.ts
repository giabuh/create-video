import {mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {describe, expect, it} from 'vitest';
import {makeTestRoot} from '../testRoot.ts';
import {setup} from './testApp.ts';
import type {BrandSummary} from '../../shared/types.ts';

async function pageBrand() {
  await makeTestRoot();
  const {req} = setup();
  const create = await req('/api/brands', {method: 'POST', json: {name: 'Test Pages'}});
  const original: BrandSummary = await create.json();
  const load = async () => ((await (await req('/api/brands')).json()) as BrandSummary[]).find(b => b.id === original.id)!;
  const put = (brand: object, baseMtime: number) => req(`/api/brands/${original.id}`, {method: 'PUT', json: {brand, baseMtime}});
  return {req, original, load, put};
}

describe('settings routes', () => {
  it('config get/put with conflict', async () => {
    await makeTestRoot();
    const {req} = setup();
    const cfg = await (await req('/api/config')).json();
    expect((await req('/api/config', {method: 'PUT', json: {config: cfg.data, baseMtime: cfg.mtime - 5000}})).status).toBe(409);
    expect((await req('/api/config', {method: 'PUT', json: {config: {x: 1}, baseMtime: cfg.mtime}})).status).toBe(400);
    const ok = await req('/api/config', {method: 'PUT', json: {config: {...cfg.data, music: {...cfg.data.music, volume: 0.3}}, baseMtime: cfg.mtime}});
    expect(ok.status).toBe(200);
  });
  it('brands', async () => {
    await makeTestRoot();
    const {req} = setup();
    const list = await (await req('/api/brands')).json();
    expect(list).toMatchObject([{id: 'demo', isDefault: true}]);
    const r = await req('/api/brands', {method: 'POST', json: {name: 'Trung tâm B'}});
    expect(r.status).toBe(201);
    const b = await r.json();
    expect(b).toMatchObject({id: 'trung-tam-b', isDefault: false, brand: {name: 'Trung tâm B', logo: null, colors: list[0].brand.colors}});
    expect((await req('/api/brands', {method: 'POST', json: {name: 'Trung tâm B'}})).status).toBe(409);
    const put = (id: string, baseMtime: number) => req(`/api/brands/${id}`, {method: 'PUT', json: {brand: b.brand, baseMtime}});
    expect((await put('trung-tam-b', b.mtime)).status).toBe(200);
    expect((await put('trung-tam-b', b.mtime - 5000)).status).toBe(409);
    expect((await put('missing', 1)).status).toBe(404);
    expect((await req('/api/brands/demo', {method: 'DELETE'})).status).toBe(409); // default brand
    expect((await req('/api/brands/missing', {method: 'DELETE'})).status).toBe(404);
    expect((await req('/api/brands/trung-tam-b', {method: 'DELETE'})).status).toBe(200);
    expect((await (await req('/api/brands')).json()).map((x: {id: string}) => x.id)).toEqual(['demo']);
  });
  it('rejects invalid or duplicate Page identities and invalid preferences without changing the brand', async () => {
    const {original, put, load} = await pageBrand();
    const page = {id: 'north', name: 'Trang miền Bắc'};
    for (const pages of [null, {}, [null], [{name: 'Trang'}], [page, {...page, name: 'Trang 2'}],
      [{...page, id: '../x'}], [{...page, name: '  '}], [{...page, phone: 42}], [{...page, logo: '../logo.png'}]]) {
      const r = await put({...original.brand, pages}, original.mtime);
      expect(r.status).toBe(400);
    }
    expect(await load()).toEqual(original);
  });
  it('keeps Page IDs and brand defaults when renaming, adding more Pages or saving from an older client', async () => {
    const {original, put, load} = await pageBrand();
    const first = {id: 'north', name: 'Miền Bắc', audience: 'Sinh viên', phone: '0123', style: 'Trẻ trung'};
    const second = {id: 'south', name: 'Miền Nam'};
    expect((await put({...original.brand, pages: [first, second]}, original.mtime)).status).toBe(200);
    const reopened = await load();
    expect(reopened.brand).toEqual({...original.brand, pages: [first, second]});
    const pages = [{...first, name: 'Hà Nội'}, second, ...[3, 4, 5].map(n => ({id: 'p' + n, name: 'Trang ' + n}))];
    expect((await put({...reopened.brand, pages}, reopened.mtime)).status).toBe(200);
    const edited = await load();
    expect(edited.brand).toEqual({...original.brand, pages});
    expect((await put({...edited.brand, pages: [second]}, edited.mtime)).status).toBe(400);
    expect((await put(original.brand, edited.mtime)).status).toBe(200);
    expect((await load()).brand.pages).toEqual(pages);
  });
  it('uploads a Page logo without replacing the brand logo or invalidating unsaved settings', async () => {
    const {req, original, load, put} = await pageBrand();
    const upload = (name: string) => req(`/api/brands/${original.id}/page-logos/${name}`, {method: 'PUT', body: '<svg/>'});
    expect((await upload('bad.txt')).status).toBe(400);
    const r = await upload('logo.svg');
    expect(r.status).toBe(200);
    const {logo} = await r.json();
    expect(await (await req(`/brands/${original.id}/${logo}`)).text()).toBe('<svg/>');
    expect((await (await upload('logo.svg')).json()).logo).not.toBe(logo);
    expect(await load()).toEqual(original);
    const brand = {...original.brand, pages: [{id: 'p1', name: 'Miền Nam', logo}]};
    expect((await put(brand, original.mtime)).status).toBe(200);
    expect((await load()).brand).toEqual(brand);
  });
  it('brand optional colors round-trip', async () => {
    await makeTestRoot();
    const {req} = setup();
    const [b] = (await (await req('/api/brands')).json()) as {brand: {colors: object}; mtime: number}[];
    const brand = {...b.brand, colors: {...b.brand.colors, accent2: '#E11D2E', surface: '#FFFFFF'}};
    expect((await req('/api/brands/demo', {method: 'PUT', json: {brand, baseMtime: b.mtime}})).status).toBe(200);
    expect((await (await req('/api/brands')).json())[0].brand.colors).toMatchObject({accent2: '#E11D2E', surface: '#FFFFFF'});
    for (const bad of [{accent2: 5}, {surface: null}]) {
      const r = await req('/api/brands/demo', {method: 'PUT', json: {brand: {...b.brand, colors: {...b.brand.colors, ...bad}}, baseMtime: b.mtime}});
      expect(r.status).toBe(400);
    }
  });
  it('templates and motion', async () => {
    const root = await makeTestRoot();
    await mkdir(path.join(root, 'studio/src/templates/fast-cut'), {recursive: true});
    await mkdir(path.join(root, 'studio/src/motion'), {recursive: true});
    for (const f of ['KineticText.tsx', 'CountUp.tsx', 'Checklist.tsx', 'registry.ts', 'schema.ts']) await writeFile(path.join(root, 'studio/src/motion', f), '');
    const {req} = setup();
    expect(await (await req('/api/templates')).json()).toEqual(['fast-cut']);
    expect(await (await req('/api/motion')).json()).toEqual(['Checklist', 'CountUp', 'KineticText']);
  });
});
