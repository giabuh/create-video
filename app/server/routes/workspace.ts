import {randomUUID} from 'node:crypto';
import {lstat, mkdir, readFile, unlink, writeFile} from 'node:fs/promises';
import {Hono} from 'hono';
import type {ProjectNote} from '../../shared/workspace.ts';
import {safeJoin} from '../paths.ts';
import {readWorkspace, updateWorkspace} from '../workspace.ts';
import {runScript} from '../scriptTool.ts';
import {bodyOf, HttpError, isObj, needProject, plainName, type Deps} from './util.ts';
import {UUID_RE} from '../chat/service.ts';

const bad = () => new HttpError(400, 'Dữ liệu làm việc không hợp lệ.');
const stale = () => new HttpError(409, 'Nội dung vừa thay đổi. Hãy xem lại trước khi gửi.');
const noteFile = (slug: string, id: string) => safeJoin('projects', slug, '.feedback', id + '.jpg');
const checked = (v: unknown, max: number) => {
  if (typeof v !== 'string' || !v.trim() || v.length > max) throw bad();
  return v.trim();
};
function noteOf(v: unknown): ProjectNote {
  if (!isObj(v)) throw bad();
  const n: ProjectNote = {id: randomUUID(), label: checked(v.label, 250), text: checked(v.text, 16000)};
  for (const k of ['scene', 'beat', 'context'] as const) if (v[k] != null) n[k] = checked(v[k], k === 'context' ? 12000 : 160);
  for (const k of ['at', 'until'] as const)
    if (v[k] != null) {
      const time = v[k];
      if (typeof time !== 'number' || !Number.isFinite(time) || time < 0) throw bad();
      n[k] = time;
    }
  return n;
}
export function workspaceRoutes(_deps: Deps) {
  const app = new Hono();
  app.get('/projects/:slug/style-frame', async (c) => {
    const slug = c.req.param('slug');
    await needProject(slug);
    const frame = await lstat(safeJoin('projects', slug, 'preview', 'style.png')).catch(() => null);
    const state = await readWorkspace(slug);
    const script = await lstat(safeJoin('projects', slug, 'script.json')).catch(() => null);
    return c.json({
      version:
        frame?.isFile() && frame.size && script && frame.mtimeMs >= Math.max(script.mtimeMs, state.styleChangedAt ?? 0)
          ? frame.mtimeMs
          : null,
    });
  });
  app.get('/projects/:slug/workspace', async (c) => {
    const slug = c.req.param('slug');
    await needProject(slug);
    return c.json(await readWorkspace(slug));
  });
  app.get('/projects/:slug/workspace/images/:id', async (c) => {
    const {slug, id} = c.req.param();
    await needProject(slug);
    if (!UUID_RE.test(id) || !(await readWorkspace(slug)).notes.some((n) => n.id === id && n.imageName))
      throw new HttpError(404, 'Không tìm thấy ảnh.');
    const file = noteFile(slug, id);
    if (!(await lstat(safeJoin('projects', slug, '.feedback'))).isDirectory() || !(await lstat(file)).isFile()) throw bad();
    c.header('Content-Type', 'image/jpeg');
    c.header('X-Content-Type-Options', 'nosniff');
    return c.body(await readFile(file));
  });
  app.post('/projects/:slug/workspace', async (c) => {
    const slug = c.req.param('slug');
    await needProject(slug);
    const b = await bodyOf(c);
    const next = await updateWorkspace(slug, async (w) => {
      switch (b.action) {
        case 'media': {
          const id = checked(b.id, 100),
            name = plainName(checked(b.name, 255));
          if (!/^[\w-]+$/.test(id) || id === '__proto__' || !(await lstat(safeJoin('library', name)).catch(() => null))?.isFile())
            throw bad();
          w.picks[id] = name;
          return;
        }
        case 'preferences':
          for (const k of ['reviewFrames', 'paused'] as const) if (typeof b[k] === 'boolean') w[k] = b[k];
          if (typeof b.style === 'string' && b.style.length <= 1000 && w.style !== b.style) {
            w.style = b.style;
            w.styleChangedAt = Date.now();
            w.framesApproved = '';
          }
          return;
        case 'approveFrames': {
          const {reply} = await runScript('show', slug);
          if (!reply.check?.approved || b.hash !== reply.check.hash || !w.reviewFrames) throw stale();
          const frame = await lstat(safeJoin('projects', slug, 'preview', 'style.png')).catch(() => null);
          if (
            !frame?.isFile() ||
            frame.size === 0 ||
            frame.mtimeMs !== b.version ||
            frame.mtimeMs < (w.styleChangedAt ?? 0) ||
            frame.mtimeMs < (await lstat(safeJoin('projects', slug, 'script.json'))).mtimeMs
          )
            throw stale();
          w.framesApproved = reply.check.hash;
          w.paused = false;
          return;
        }
        case 'dismiss':
          w.proposals = w.proposals.filter((p) => p.id !== b.id);
          return;
        case 'answers':
          if (!isObj(b.answers)) throw bad();
          for (const [id, v] of Object.entries(b.answers)) {
            const decision = w.decisions.find((q) => q.id === id);
            if (!decision) throw stale();
            w.answers = {...w.answers, [decision.title]: checked(v, 4000)};
            w.decisions = w.decisions.filter((q) => q.id !== id);
          }
          return;
        case 'note': {
          const note = noteOf(b.note);
          if (b.image) {
            if (typeof b.image !== 'string' || b.image.length > 14000000 || !b.image.startsWith('data:image/jpeg;base64,'))
              throw bad();
            const buf = Buffer.from(b.image.slice(23), 'base64');
            if (buf[0] !== 255 || buf[1] !== 216 || buf[2] !== 255) throw bad();
            const dir = safeJoin('projects', slug, '.feedback');
            await mkdir(dir, {recursive: true});
            if (!(await lstat(dir)).isDirectory()) throw bad();
            await writeFile(noteFile(slug, note.id), buf, {flag: 'wx'});
            note.imageName = note.id + '.jpg';
          }
          w.notes.push(note);
          return;
        }
        case 'remove': {
          const id = checked(b.id, 36);
          if (!UUID_RE.test(id)) throw bad();
          const n = w.notes.find((n) => n.id === id);
          if (n?.imageName && (await lstat(safeJoin('projects', slug, '.feedback')).catch(() => null))?.isDirectory())
            await unlink(noteFile(slug, id)).catch((e) => {
              if (e.code !== 'ENOENT') throw e;
            });
          w.notes = w.notes.filter((n) => n.id !== id);
          return;
        }
        default:
          throw bad();
      }
    });
    return c.json(next);
  });
  return app;
}
