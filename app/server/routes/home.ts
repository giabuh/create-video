import {mainProjects} from '../variants.ts';
import {stat} from 'node:fs/promises';
import {Hono} from 'hono';
import type {HomeStatus} from '../../shared/home.ts';
import type {ScriptFile} from '../../shared/types.ts';
import {projectSlugs} from './util.ts';
import {safeJoin} from '../paths.ts';
import {readJsonOr} from '../store.ts';
import {needsFrameReview} from '../../shared/workspace.ts';
import {frameVersion, readWorkspaceVersion} from '../workspace.ts';

async function summary(slug: string): Promise<HomeStatus> {
  const [script, workspace] = await Promise.all([
    readJsonOr<ScriptFile | null>(safeJoin('projects', slug, 'script.json'), null).catch(() => null),
    readWorkspaceVersion(slug).catch(async () => ({
      data: null,
      mtime: await stat(safeJoin('projects', slug, 'workspace.json')).then(s => Math.floor(s.mtimeMs), () => 0),
    })),
  ]);
  const work = workspace.data;
  const status = script?.data?.status ?? null;
  const pending: string[] = [];
  if (!script) pending.push('Kiểm tra tệp kịch bản');
  if (status === 'directions') pending.push('Chọn hướng kể chuyện');
  if (status === 'review') pending.push('Duyệt kịch bản');
  if (!work || !Array.isArray(work.decisions) || !Array.isArray(work.proposals) || !Array.isArray(work.notes)) pending.push('Kiểm tra dữ liệu dự án');
  else {
    const hash = script?.data?.approved?.hash;
    if (status === 'approved' && hash && needsFrameReview(work, hash)) {
      const frame = await stat(safeJoin('projects', slug, 'preview', 'style.png')).catch(() => null);
      if (frameVersion(frame, script?.mtime ?? 0, work.styleChangedAt) !== null) pending.push('Duyệt khung hình mẫu');
    }
    pending.push(...work.decisions.map(d => d?.title).filter(t => typeof t === 'string'));
    const drafts = work.notes.filter(n => n && !n.sent).length;
    if (drafts) pending.push(`${drafts} góp ý chưa gửi`);
    if (work.proposals.length) pending.push(`${work.proposals.length} đề xuất chỉnh sửa`);
  }
  return {slug, mtime: Math.max(script?.mtime ?? 0, workspace.mtime), status, pending};
}

export function homeRoutes(): Hono {
  const app = new Hono();
  app.get('/home', async c => {
    const slugs = await mainProjects(await projectSlugs());
    return c.json(await Promise.all(slugs.map(summary)));
  });
  return app;
}
