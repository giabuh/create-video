import {readFile, rm, stat, lstat, readdir} from 'node:fs/promises';
import path from 'node:path';
import {Hono} from 'hono';
import {SLUG_RE, repoRoot, safeJoin} from '../paths.ts';
import {createQuotaReader} from '../chat/quota.ts';
import {agentLog} from '../chat/agents.ts';
import {getCheckpoint} from '../chat/checkpoint.ts';
import {UUID_RE} from '../chat/service.ts';
import {
  IMAGE_NAME_RE,
  IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MAX_IMAGES,
  imageExists,
  localImageDir,
  imageDir,
  imagePath,
  newImageName,
} from '../chat/images.ts';
import {listSkills} from '../chat/skills.ts';
import {saveUpload} from './uploads.ts';
import {bodyOf, HttpError} from './util.ts';
import type {Deps} from './util.ts';

const MAX_TEXT = 20_000;
const SCREEN_RE = /^\/[\w\-./]{0,199}$/;
const slugOf = (v: unknown): string | null => {
  if (v == null) return null;
  if (typeof v !== 'string' || !SLUG_RE.test(v)) throw new HttpError(400, 'bad slug');
  return v;
};
const idOf = (id: string): string => {
  if (!UUID_RE.test(id)) throw new HttpError(404, 'chat not found');
  return id;
};

export function chatRoutes(deps: Deps): Hono {
  const {chat} = deps;
  const app = new Hono();
  app.get('/projects/:slug/chat-results', async c => {
    const slug = slugOf(c.req.param('slug'));
    if (!slug) throw new HttpError(400, 'bad project');
    const dir = safeJoin('projects', slug);
    if (!(await lstat(dir).catch(() => null))?.isDirectory()) throw new HttpError(404, 'Không tìm thấy dự án');
    const preview = path.join(dir, 'preview');
    const frames = (await lstat(preview).catch(() => null))?.isDirectory()
      ? (await readdir(preview, {withFileTypes: true})).filter(f => f.isFile() && /^[^./]+[.](png|jpg)$/.test(f.name)).map(f => f.name)
      : [];
    const file = path.join(dir, 'audit.json');
    const st = await lstat(file).catch(() => null);
    const audit =
      st?.isFile() && st.size <= 4 * 1024 * 1024
        ? await readFile(file, 'utf8')
            .then(text => JSON.parse(text))
            .catch(() => null)
        : null;
    // A standalone audit may leave a previous draft's images in preview/. The review
    // publisher writes this manifest after all sheets for a passing audit are in place.
    const manifest = frames.length ? await lstat(path.join(preview, '.reel-review.json')).catch(() => null) : null;
    const reviewReady = !!st && !!manifest?.isFile() && manifest.mtimeMs >= st.mtimeMs;
    return c.json({frames, audit, reviewReady});
  });
  app.get('/chat/models', async c => c.json(await chat.models()));
  app.get('/chat/accounts', async c => c.json(await chat.accounts()));
  const quota = createQuotaReader();
  app.get('/chat/accounts/:account/quota', async c => {
    c.header('Cache-Control','no-store');
    const data = await quota(c.req.param('account'),c.req.query('refresh') === '1');
    if (!data) throw new HttpError(404,'Không tìm thấy tài khoản');
    return c.json(data);
  });
  app.get('/chat/skills', async c => c.json(await listSkills(repoRoot())));
  app.get('/chats', async c => c.json(await chat.list(c.req.query('q')?.slice(0, 200))));
  app.post('/chats', async c => {
    const b = await bodyOf(c);
    const engine = b.engine ?? 'claude';
    if (engine !== 'claude' && engine !== 'codex') throw new HttpError(400, 'engine must be claude or codex');
    return c.json(await chat.create(slugOf(b.slug), engine), 201);
  });
  app.get('/chats/:id', async c => {
    const d = await chat.get(idOf(c.req.param('id')));
    if (!d) throw new HttpError(404, 'chat not found');
    return c.json(d);
  });
  app.get('/chats/:id/agents/:tool', async c => {
    const id = idOf(c.req.param('id'));
    const tool = c.req.param('tool');
    const detail = await chat.get(id);
    if (detail?.chat.engine !== 'claude' || !detail.events.some(e => e.kind === 'tool' && e.id === tool && (e.name === 'Agent' || e.name === 'Task')))
      throw new HttpError(404, 'Không tìm thấy tác vụ con trong phiên này.');
    return c.json(await agentLog(id, tool));
  });
  app.put('/chats/:id/images/:filename', async c => {
    const id = idOf(c.req.param('id'));
    if (!(await chat.get(id))) throw new HttpError(404, 'chat not found');
    const ext = path.extname(c.req.param('filename')).toLowerCase();
    if (!IMAGE_TYPES[ext]) throw new HttpError(400, 'chỉ nhận ảnh png, jpg, webp, gif');
    if (Number(c.req.header('content-length')) > MAX_IMAGE_BYTES) throw new HttpError(413, 'ảnh quá 10 MB');
    if (!(await localImageDir(id, true))) throw new HttpError(400, 'Thư mục tệp không hợp lệ');
    const dir = imageDir(id);
    const name = await saveUpload(c, dir, newImageName(ext));
    if ((await stat(path.join(dir, name))).size > MAX_IMAGE_BYTES) {
      await rm(path.join(dir, name), {force: true});
      throw new HttpError(413, 'ảnh quá 10 MB');
    }
    return c.json({name}, 201);
  });
  app.get('/chats/:id/images/:name', async c => {
    const id = idOf(c.req.param('id')),
      name = c.req.param('name');
    if (!IMAGE_TYPES[path.extname(name)] || !(await imageExists(id, name))) throw new HttpError(404, 'image not found');
    const buf = await readFile(imagePath(id, name)).catch(() => {
      throw new HttpError(404, 'image not found');
    });
    c.header('Content-Type', IMAGE_TYPES[path.extname(name)]);
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Cache-Control', 'private, max-age=31536000, immutable');
    return c.body(buf);
  });
  app.post('/chats/:id/messages', async c => {
    const id = idOf(c.req.param('id'));
    const b = await bodyOf(c);
    const images = b.images ?? [];
    if (!Array.isArray(images) || images.length > MAX_IMAGES || !images.every(n => typeof n === 'string' && IMAGE_NAME_RE.test(n)))
      throw new HttpError(400, 'images must be up to 4 uploaded image names');
    if (typeof b.text !== 'string' || b.text.length > MAX_TEXT || (!b.text.trim() && !images.length))
      throw new HttpError(400, 'text must be 1–20000 characters');
    if (typeof b.account !== 'string') throw new HttpError(400, 'account must be a string');
    if (b.requestId !== undefined && (typeof b.requestId !== 'string'||!UUID_RE.test(b.requestId))) throw new HttpError(400,'bad request id');
    const opt = (v: unknown, k: string) => {
      if (v != null && typeof v !== 'string') throw new HttpError(400, `${k} must be a string`);
      return v ?? undefined;
    }; // checked against the engine's list in send
    const screen = typeof b.screen === 'string' && SCREEN_RE.test(b.screen) ? b.screen : '/'; // path-like only: it goes into the system prompt
    const access = b.access ?? 'workspace',
      mode = b.mode ?? 'send';
    if (access !== 'read' && access !== 'workspace' && access !== 'full') throw new HttpError(400, 'bad access');
    if (mode !== 'send' && mode !== 'queue' && mode !== 'steer' && mode !== 'auto') throw new HttpError(400, 'bad mode');
    if (b.overview !== undefined && typeof b.overview !== 'boolean') throw new HttpError(400, 'bad overview');
    if (b.noteIds !== undefined && (!Array.isArray(b.noteIds) || !b.noteIds.length ||
        !b.noteIds.every(k=>typeof k==='string' && UUID_RE.test(k)))) throw new HttpError(400,'Mã góp ý không hợp lệ.');
    await chat.send(
      id,
      {
        access,
        text: b.text,
        account: b.account,
        requestId:b.requestId,
        model: opt(b.model, 'model'),
        effort: opt(b.effort, 'effort'),
        screen,
        slug: slugOf(b.slug),
        ...(b.overview && {overview: true}),
        images,
      },
      mode, b.noteIds,
    );
    return c.body(null, 202);
  });
  app.post('/chats/:id/stop', c => {
    if (!chat.stop(idOf(c.req.param('id')))) throw new HttpError(409, 'chat is not running');
    return c.body(null, 204);
  });
  app.patch('/chats/:id', async c => {
    const b = await bodyOf(c);
    if (b.title !== undefined && (typeof b.title !== 'string' || !b.title.trim() || b.title.length > 140))
      throw new HttpError(400, 'Tên phiên không hợp lệ');
    await chat.edit(idOf(c.req.param('id')), {
      ...(typeof b.title === 'string' && {title: b.title.trim()}),
      ...(typeof b.archived === 'boolean' && {archived: b.archived}),
      ...(typeof b.pinned === 'boolean' && {pinned: b.pinned}),
    });
    return c.body(null, 204);
  });
  app.post('/chats/:id/fork', async c => {
    const b = await bodyOf(c);
    if ((b.engine !== 'codex' && b.engine !== 'claude') || (b.index !== undefined && typeof b.index !== 'number'))
      throw new HttpError(400, 'bad fork');
    return c.json(await chat.create(null, b.engine, idOf(c.req.param('id')), b.index, b.compact === true), 201);
  });
  app.post('/chats/:id/queue', async c => {
    const b = await bodyOf(c);
    if (typeof b.action !== 'string' || typeof b.id !== 'string') throw new HttpError(400, 'bad queue');
    await chat.queue(idOf(c.req.param('id')), b.id, b.action, typeof b.text === 'string' ? b.text : undefined);
    return c.json({ok: true});
  });
  app.post('/chats/:id/answer', async c => {
    const b = await bodyOf(c);
    if (typeof b.id !== 'string' || (typeof b.allow !== 'boolean' && b.answers === undefined)) throw new HttpError(400, 'bad reply');
    const answers: Record<string, string[]> = Object.create(null);
    if (b.answers !== undefined) {
      if (!b.answers || typeof b.answers !== 'object' || Array.isArray(b.answers) || JSON.stringify(b.answers).length > MAX_TEXT)
        throw new HttpError(400, 'bad answers');
      for (const [k, v] of Object.entries(b.answers)) {
        if (!Array.isArray(v) || !v.every(x => typeof x === 'string')) throw new HttpError(400, 'bad answer');
        answers[k] = v;
      }
    }
    await chat.answer(idOf(c.req.param('id')), b.id, {
      ...(typeof b.allow === 'boolean' && {allow: b.allow}),
      ...(b.answers !== undefined && {answers}),
    });
    return c.body(null, 204);
  });
  app.get('/chats/:id/checkpoints/:key', async c => {
    const id = idOf(c.req.param('id')), key = idOf(c.req.param('key'));
    const slug = await chat.checkpointSlug(id, key, slugOf(c.req.query('slug')));
    return c.json(await getCheckpoint(id, slug, key));
  });
  app.post('/chats/:id/checkpoints/:key', async c => {
    const b = await bodyOf(c);
    const id = idOf(c.req.param('id')), key = idOf(c.req.param('key'));
    const slug = await chat.checkpointSlug(id, key, slugOf(c.req.query('slug')));
    if (deps.jobs.hasLive(j => j.project === slug)) throw new HttpError(409, 'Dự án đang chạy tác vụ');
    return c.json(await chat.restore(id, key, b.rewind === true, slug));
  });
  return app;
}
