import {mkdir, readdir, readFile, rm, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {Hono} from 'hono';
import {IMAGE_EXTS, repoRoot, safeJoin, sanitizeFilename, slugify, SLUG_RE} from '../paths.ts';
import {readJson, writeJsonAtomic} from '../store.ts';
import type {BrandFile, BrandSummary} from '../../shared/types.ts';
import {DEFAULT_ACCENT2, DEFAULT_SURFACE} from '../../shared/brandDefaults.ts';
import {bodyOf, HttpError, isObj, mtimeField, plainName, readConfigV, readStoryboardOrNull, slugParam} from './util.ts';
import type {Deps} from './util.ts';
import {saveUpload} from './uploads.ts';

const configFile = () => path.join(repoRoot(), 'config.json');
const brandFile = (id: string) => safeJoin('brands', id, 'brand.json');
const COLORS = ['primary', 'accent', 'text', 'background']; // required; accent2 and surface are optional but must be strings when present
const OPTIONAL_COLORS = ['accent2', 'surface'];

function validatePages(pages: unknown) {
  if (!Array.isArray(pages)) throw new HttpError(400, 'Danh sách Page không hợp lệ');
  const ids = new Set<string>();
  for (const page of pages) {
    if (!isObj(page) || typeof page.id !== 'string' || !SLUG_RE.test(page.id) || ids.has(page.id))
      throw new HttpError(400, 'Mã Page không hợp lệ hoặc bị trùng');
    ids.add(page.id);
    if (typeof page.name !== 'string' || !page.name.trim()) throw new HttpError(400, 'Thiếu tên Page');
    for (const key of ['audience', 'phone', 'style']) {
      if (page[key] !== undefined && typeof page[key] !== 'string') throw new HttpError(400, 'Thông tin Page không hợp lệ');
    }
    if (page.logo !== undefined && (typeof page.logo !== 'string' || !IMAGE_EXTS.includes(path.extname(plainName(page.logo)).toLowerCase())))
      throw new HttpError(400, 'Logo Page không hợp lệ');
  }
  return ids;
}

async function brandSummary(id: string, defaultId: string): Promise<BrandSummary> {
  const v = await readJson<BrandFile>(brandFile(id));
  return {id, brand: v.data, isDefault: id === defaultId, mtime: v.mtime};
}

export function settingsRoutes(_deps: Deps): Hono {
  const app = new Hono();
  app.get('/config', async c => c.json(await readConfigV()));
  app.put('/config', async c => {
    const b = await bodyOf(c);
    if (!isObj(b.config) || !isObj(b.config.defaults) || !isObj(b.config.voices)) throw new HttpError(400, 'config must have defaults and voices');
    return c.json({mtime: await writeJsonAtomic(configFile(), b.config, mtimeField(b.baseMtime))});
  });

  app.get('/brands', async c => {
    const defaultId = (await readConfigV()).data.defaults.brand;
    const out: BrandSummary[] = [];
    for (const d of await readdir(safeJoin('brands'), {withFileTypes: true}).catch(() => [])) {
      if (!d.isDirectory() || !SLUG_RE.test(d.name)) continue;
      try { out.push(await brandSummary(d.name, defaultId)); } catch { /* dir without a valid brand.json */ }
    }
    return c.json(out.sort((a, b) => a.id.localeCompare(b.id)));
  });

  app.put('/brands/:id', async c => {
    const id = slugParam(c.req.param('id'), 'brand id');
    const b = await bodyOf(c);
    const brand = b.brand;
    if (!isObj(brand) || typeof brand.name !== 'string' || !isObj(brand.colors) || !COLORS.every(k => typeof (brand.colors as Record<string, unknown>)[k] === 'string') || !OPTIONAL_COLORS.every(k => (brand.colors as Record<string, unknown>)[k] === undefined || typeof (brand.colors as Record<string, unknown>)[k] === 'string')) throw new HttpError(400, 'bad brand');
    const baseMtime = mtimeField(b.baseMtime);
    const current = await readJson<BrandFile>(brandFile(id)).catch(() => { throw new HttpError(404, 'brand not found'); });
    // Older clients omit Pages. Keep their identities for assignments and past publications.
    if (brand.pages === undefined) brand.pages = current.data.pages;
    else {
      const ids = validatePages(brand.pages);
      if (current.mtime === baseMtime && current.data.pages?.some(p => !ids.has(p.id)))
        throw new HttpError(400, 'Không thể xoá hoặc đổi mã Page đã lưu');
    }
    return c.json({mtime: await writeJsonAtomic(brandFile(id), brand, baseMtime)});
  });

  app.put('/brands/:id/page-logos/:filename', async c => {
    const id = slugParam(c.req.param('id'), 'brand id');
    const name = sanitizeFilename(c.req.param('filename'), IMAGE_EXTS);
    await readFile(brandFile(id)).catch(() => { throw new HttpError(404, 'brand not found'); });
    return c.json({logo: await saveUpload(c, safeJoin('brands', id), name)});
  });

  app.post('/brands', async c => {
    const b = await bodyOf(c);
    if (typeof b.name !== 'string' || !/[\p{L}\p{N}]/u.test(b.name)) throw new HttpError(400, 'bad name');
    const id = slugParam(slugify(b.name), 'name');
    const {data: config} = await readConfigV();
    const base = await readJson<BrandFile>(brandFile(config.defaults.brand)).then(v => v.data.colors, () => ({primary: '#1E3A8A', accent: '#FFD400', text: '#FFFFFF', background: '#0B1530', accent2: DEFAULT_ACCENT2, surface: DEFAULT_SURFACE}));
    await mkdir(safeJoin('brands'), {recursive: true});
    await mkdir(safeJoin('brands', id)).catch(e => { throw (e as NodeJS.ErrnoException).code === 'EEXIST' ? new HttpError(409, 'brand exists') : e; });
    const brand: BrandFile = {name: b.name.trim(), logo: null, colors: base, cta: {}};
    await writeFile(brandFile(id), JSON.stringify(brand, null, 2) + '\n', {flag: 'wx'});
    return c.json(await brandSummary(id, config.defaults.brand), 201);
  });

  app.delete('/brands/:id', async c => {
    const id = slugParam(c.req.param('id'), 'brand id');
    if ((await readConfigV()).data.defaults.brand === id) throw new HttpError(409, 'Không xoá được brand mặc định');
    for (const d of await readdir(safeJoin('projects'), {withFileTypes: true}).catch(() => [])) {
      const sb = await readStoryboardOrNull(d.name);
      if (sb?.data.brand === id) throw new HttpError(409, `Dự án "${d.name}" đang dùng brand này`);
    }
    await readFile(brandFile(id)).catch(() => { throw new HttpError(404, 'brand not found'); });
    await rm(safeJoin('brands', id), {recursive: true});
    return c.json({ok: true});
  });

  app.get('/templates', async c => {
    const dirs = await readdir(path.join(repoRoot(), 'studio/src/templates'), {withFileTypes: true}).catch(() => []);
    return c.json(dirs.filter(d => d.isDirectory()).map(d => d.name).sort());
  });

  app.get('/motion', async c => { // one component per studio/src/motion/<Name>.tsx (the app's forms read the registry itself)
    const files = await readdir(path.join(repoRoot(), 'studio/src/motion')).catch(() => [] as string[]);
    return c.json(files.filter(f => /^[A-Z][A-Za-z0-9]*\.tsx$/.test(f)).map(f => f.slice(0, -4)).sort());
  });
  return app;
}
