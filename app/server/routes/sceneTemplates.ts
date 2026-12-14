import {execFile} from 'node:child_process';
import {readFile, stat} from 'node:fs/promises';
import path from 'node:path';
import {Hono} from 'hono';
import {repoRoot, safeJoin} from '../paths.ts';
import {recipes} from '../../shared/recipes.ts';
import type {IdeaType, RecipeLikes, ScenePreview, SceneTemplate, SceneTemplatePendingCount, SceneTemplatesResponse, VideoStyleInfo} from '../../shared/sceneTemplates.ts';
import {HttpError, bodyOf, isObj} from './util.ts';

const tool = path.resolve(import.meta.dirname, '../../../tools/scenes.py');
const SCENE_ID = /^[A-Z][A-Za-z0-9]{0,63}$/;
const REASON_MAX = 200;
const TOOL_TIMEOUT_MS = 20_000;
// What the creator reads. The tool's own text names files and folders, so it goes to the server log only.
const LIBRARY_FAILED = 'Thư viện mẫu cảnh đang gặp lỗi nên chưa mở được.';
const DECISION_FAILED = 'Chưa lưu được thay đổi cho mẫu cảnh này.';
const LIKE_FAILED = 'Chưa lưu được lượt thích.';

/** tools/scenes.py is the only writer of scene-library.json: every decision goes through it, against the app's root.
 *  A refusal (exit 1 with {ok: false, error}) answers `status`, anything else 500; both carry only `message`, and the
 *  tool's text is logged. */
function scenes<T>(status: number, message: string, ...args: string[]): Promise<T> {
  return new Promise((resolve, reject) => {
    execFile('python3', [tool, ...args, '--json', '--root', repoRoot()], {maxBuffer: 16 * 1024 * 1024, timeout: TOOL_TIMEOUT_MS}, (err, stdout) => {
      let out: unknown = null;
      try { out = JSON.parse(stdout); } catch { /* crash: no JSON */ }
      if (isObj(out) && out.ok === true) resolve(out as T);
      else {
        // exit 1 is a refusal; a usage error (exit 2, JSON too under --json) is the app's own bug: 500
        const refused = (err as {code?: unknown} | null)?.code === 1 && isObj(out) && typeof out.error === 'string';
        console.error(`scenes.py ${args[0]}:`, refused ? (out as {error: string}).error : err?.message ?? 'no JSON output');
        reject(new HttpError(refused ? status : 500, message));
      }
    });
  });
}

const readList = async <T>(file: string): Promise<T[]> => {
  const v: unknown = await readFile(path.join(repoRoot(), file), 'utf8').then(JSON.parse).catch(() => []);
  return Array.isArray(v) ? v as T[] : [];
};

/** Clips the gallery rendered for scene templates, by template id. A clip listed in the index but gone from disk is dropped. */
async function previews(): Promise<Map<string, ScenePreview[]>> {
  const raw: unknown = await readFile(safeJoin('samples', 'index.json'), 'utf8').then(JSON.parse).catch(() => null);
  const items = isObj(raw) && Array.isArray(raw.items) ? raw.items : [];
  const out = new Map<string, ScenePreview[]>();
  await Promise.all(items.map(async (i: unknown) => {
    if (!isObj(i) || i.group !== 'scene' || typeof i.template !== 'string' || typeof i.layout !== 'string' || typeof i.style !== 'string' || typeof i.file !== 'string') return;
    const ok = await stat(safeJoin('samples', i.file)).then(s => s.isFile(), () => false);
    if (ok) out.set(i.template, [...(out.get(i.template) ?? []), {layout: i.layout, style: i.style, file: i.file}]);
  }));
  for (const list of out.values()) list.sort((a, b) => a.file.localeCompare(b.file));
  return out;
}

type Listed = Omit<SceneTemplate, 'previews'> & {example?: unknown};
async function templates(): Promise<SceneTemplate[]> {
  const key = await libraryKey();
  const [{templates: list}, clips] = await Promise.all([scenes<{templates: Listed[]}>(500, LIBRARY_FAILED, 'list'), previews()]);
  pendingCache = {key, at: Date.now(), pending: list.filter(t => t.status === 'pending').length};
  return list.map(({example: _example, ...t}) => ({...t, previews: clips.get(t.id) ?? []}));
}

/** What the pending count depends on: the state file (every writer goes through tools/scenes.py, from the app, the CLI or
 *  the export hook) and the template folders. Taken before the list is read, so a change during the read makes it stale. */
async function libraryKey(): Promise<string> {
  const root = repoRoot();
  const mtime = (p: string) => stat(path.join(root, p)).then(s => s.mtimeMs, () => 0);
  return [root, await mtime('scene-library.json'), await mtime('studio/src/scenes')].join('|');
}
// Home asks for the count on every visit: answered from the last list while nothing above changed (TTL catches meta.json edits)
const PENDING_TTL_MS = 60_000;
let pendingCache: {key: string; at: number; pending: number} | null = null;

export function sceneTemplateRoutes(): Hono {
  const app = new Hono();

  app.get('/scene-templates', async c => {
    const [list, styles, ideaTypes] = await Promise.all([
      templates(), readList<VideoStyleInfo>('studio/src/styles/styles.json'), readList<IdeaType>('studio/src/scenes/idea-types.json'),
    ]);
    return c.json({templates: list, styles, ideaTypes} satisfies SceneTemplatesResponse);
  });

  app.get('/scene-templates/pending-count', async c => {
    const key = await libraryKey();
    if (!(pendingCache && pendingCache.key === key && Date.now() - pendingCache.at < PENDING_TTL_MS)) await templates();
    return c.json({pending: pendingCache?.pending ?? 0} satisfies SceneTemplatePendingCount);
  });

  for (const action of ['accept', 'reject', 'restore'] as const) {
    app.post(`/scene-templates/:id/${action}`, async c => {
      const id = c.req.param('id');
      if (!SCENE_ID.test(id)) throw new HttpError(400, 'Mã mẫu cảnh không hợp lệ.');
      const args: string[] = [action, id];
      if (action === 'reject') {
        const body: unknown = await c.req.json().catch(() => ({})); // the reason is optional, and so is the body
        const reason = isObj(body) ? body.reason : undefined;
        if (reason !== undefined && typeof reason !== 'string') throw new HttpError(400, 'Lý do phải là một dòng chữ.');
        const line = (reason ?? '').replace(/\s+/g, ' ').trim().slice(0, REASON_MAX);
        if (line) args.push(`--reason=${line}`); // one token: a reason starting with "-" stays a value
      }
      await scenes(409, DECISION_FAILED, ...args);
      const t = (await templates()).find(x => x.id === id);
      if (!t) throw new HttpError(404, 'Không còn mẫu cảnh này.');
      return c.json(t);
    });
  }

  app.get('/recipes/likes', async c => {
    // reading is not writing: the likes stay readable while a scene template's meta.json is being edited
    const raw: unknown = await readFile(path.join(repoRoot(), 'scene-library.json'), 'utf8').then(JSON.parse).catch(() => null);
    const liked = isObj(raw) && Array.isArray(raw.likedRecipes) ? raw.likedRecipes.filter((x): x is string => typeof x === 'string') : [];
    return c.json({liked} satisfies RecipeLikes);
  });
  app.put('/recipes/likes/:id', async c => {
    const id = c.req.param('id');
    if (!recipes.some(r => r.id === id)) throw new HttpError(404, 'Không có công thức dựng cảnh này.');
    const {liked} = await bodyOf(c);
    if (typeof liked !== 'boolean') throw new HttpError(400, 'Thiếu lựa chọn thích hay bỏ thích.');
    const out = await scenes<{likedRecipes: string[]}>(409, LIKE_FAILED, liked ? 'like' : 'unlike', id);
    return c.json({liked: out.likedRecipes} satisfies RecipeLikes);
  });
  return app;
}
