import {readdir} from 'node:fs/promises';
import {Hono} from 'hono';
import {historyDetail, listHistory, pinHistory, recordEdit, restoreHistory} from '../chat/checkpoint.ts';
import {compact, historyUsage, readHistory} from '../chat/historyStore.ts';
import {safeJoin, SLUG_RE} from '../paths.ts';
import {withSlugLock} from '../slugLock.ts';
import {bodyOf, HttpError, needEditable, needProject, plainName, type Deps} from './util.ts';

async function projects() {
  const dirs = await readdir(safeJoin('projects'), {withFileTypes: true}).catch(() => []);
  return dirs.filter(d => d.isDirectory() && SLUG_RE.test(d.name)).map(d => d.name);
}

export async function references(name: string) {
  const matches: string[] = [];
  for (const slug of await projects()) {
    const used = await withSlugLock(slug, async () => {
      const index = await readHistory(slug);
      return Object.values(index.blobs).some(b => b.media.includes(name));
    });
    if (used) matches.push(slug);
  }
  return matches.sort();
}

export async function checkReferences(name: string, acknowledgement?: string) {
  const slugs = await references(name);
  if (slugs.length && acknowledgement !== slugs.join(',')) {
    throw new HttpError(409, 'Mốc khôi phục đang dùng tệp này. Hãy kiểm tra lại trước khi xoá.', slugs);
  }
}

function side(v: unknown) {
  if (v !== 'before' && v !== 'after') throw new HttpError(400, 'Chọn trạng thái trước hoặc sau chỉnh sửa.');
  return v;
}

export function historyRoutes({jobs, chat}: Deps) {
  const app = new Hono();
  const available = async (slug: string) => {
    await needProject(slug);
    await needEditable(slug);
    if (chat.projectBusy(slug) || jobs.hasLive(j => j.project === slug)) {
      throw new HttpError(409, 'Chờ công việc đang chạy hoàn tất trước khi khôi phục hoặc tạo mốc.');
    }
  };
  app.get('/history/references/:name', async c => c.json(await references(plainName(c.req.param('name')))));
  app.get('/history/usage', async c => {
    const rows = [];
    for (const slug of await projects()) {
      const row = await withSlugLock(slug, async () => historyUsage(slug, await readHistory(slug)));
      if (row.ordinary || row.protected) rows.push(row);
    }
    return c.json(rows.sort((a, b) => a.slug.localeCompare(b.slug)));
  });
  app.get('/projects/:slug/history', async c => {
    const slug = c.req.param('slug');
    await needProject(slug);
    return c.json(await withSlugLock(slug, () => listHistory(slug)));
  });
  app.post('/projects/:slug/history', async c => {
    const slug = c.req.param('slug');
    await withSlugLock(slug, async () => {
      await available(slug);
      await recordEdit(slug, {label: 'Mốc đã lưu', pinned: true}, async () => {});
    });
    return c.body(null, 204);
  });
  app.post('/projects/:slug/history/compact', async c => {
    const slug = c.req.param('slug');
    const {keep} = await bodyOf(c);
    if (keep !== 10 && keep !== 50) throw new HttpError(400, 'Chọn giữ 10 hoặc 50 mốc thường.');
    await withSlugLock(slug, async () => {
      await needProject(slug);
      await needEditable(slug);
      await compact(slug, await readHistory(slug), keep);
    });
    return c.body(null, 204);
  });
  app.get('/projects/:slug/history/:id', async c => {
    const {slug, id} = c.req.param();
    await needProject(slug);
    return c.json(await withSlugLock(slug, () => historyDetail(slug, id, side(c.req.query('side') ?? 'after'))));
  });
  app.post('/projects/:slug/history/:id/pin', async c => {
    const {slug, id} = c.req.param();
    const {pinned} = await bodyOf(c);
    if (typeof pinned !== 'boolean') throw new HttpError(400, 'Cần chọn ghim hoặc bỏ ghim.');
    await withSlugLock(slug, async () => {
      await needProject(slug);
      await needEditable(slug);
      await pinHistory(slug, id, pinned);
    });
    return c.body(null, 204);
  });
  app.post('/projects/:slug/history/:id/restore', async c => {
    const {slug, id} = c.req.param();
    const body = await bodyOf(c);
    const {selected} = body;
    if (!Array.isArray(selected) || !selected.length || selected.some(s => typeof s !== 'string')) throw new HttpError(400, 'Chọn ít nhất một mục.');
    return c.json(await withSlugLock(slug, async () => {
      await available(slug);
      return restoreHistory(slug, id, side(body.side), selected);
    }));
  });
  return app;
}
