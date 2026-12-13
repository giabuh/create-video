import {readdir, stat} from 'node:fs/promises';
import {Hono} from 'hono';
import type {HomeStatus} from '../../shared/home.ts';
import type {ScriptFile} from '../../shared/types.ts';
import {safeJoin, SLUG_RE} from '../paths.ts';
import {readJsonOr} from '../store.ts';
import {readWorkspace} from '../workspace.ts';

async function summary(slug: string): Promise<HomeStatus> {
  const [script, work, workspaceTime] = await Promise.all([
    readJsonOr<ScriptFile | null>(safeJoin('projects', slug, 'script.json'), null).catch(() => null),
    readWorkspace(slug).catch(() => null),
    stat(safeJoin('projects', slug, 'workspace.json')).then(s => Math.floor(s.mtimeMs), () => 0),
  ]);
  const status = script?.data?.status ?? null;
  const pending: string[] = [];
  if (!script) pending.push('Kiểm tra tệp kịch bản');
  if (status === 'directions') pending.push('Chọn hướng kể chuyện');
  if (status === 'review') pending.push('Duyệt kịch bản');
  if (!work || !Array.isArray(work.decisions) || !Array.isArray(work.proposals) || !Array.isArray(work.notes)) pending.push('Kiểm tra dữ liệu dự án');
  else {
    const hash = script?.data?.approved?.hash;
    if (status === 'approved' && work.reviewFrames && hash && work.framesApproved !== hash &&
      await stat(safeJoin('projects', slug, 'preview', 'style.png')).then(s => s.isFile() && s.size > 0 && s.mtimeMs>=Math.max(script?.mtime??0,work.styleChangedAt??0), () => false)) {
      pending.push('Duyệt khung hình mẫu');
    }
    pending.push(...work.decisions.map(d => d?.title).filter(t => typeof t === 'string'));
    const drafts = work.notes.filter(n => n && !n.sent).length;
    if (drafts) pending.push(`${drafts} góp ý chưa gửi`);
    if (work.proposals.length) pending.push(`${work.proposals.length} đề xuất chỉnh sửa`);
  }
  return {slug, mtime: Math.max(script?.mtime ?? 0, workspaceTime), status, pending};
}

export function homeRoutes(): Hono {
  const app = new Hono();
  app.get('/home', async c => {
    const entries = await readdir(safeJoin('projects'), {withFileTypes: true}).catch(e => {
      if (e.code === 'ENOENT') return [];
      throw e;
    });
    const names = entries.filter(d => d.isDirectory() && SLUG_RE.test(d.name));
    return c.json(await Promise.all(names.map(d => summary(d.name))));
  });
  return app;
}
