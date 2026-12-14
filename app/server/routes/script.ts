import {Hono} from 'hono';
import {workflow} from '../workflow.ts';
import {recordEdit} from '../chat/checkpoint.ts';
import {safeJoin} from '../paths.ts';
import {runScript, SCRIPT_CONFLICT} from '../scriptTool.ts';
import type {ScriptReply} from '../scriptTool.ts';
import {withSlugLock} from '../slugLock.ts';
import type {ScriptPayload} from '../../shared/types.ts';
import {bodyOf, HttpError, needEditable, needProject} from './util.ts';
import type {Deps} from './util.ts';

const CONFLICT_MSG = 'Kịch bản vừa thay đổi, hãy xem lại.';
// Values become argv items of tools/script.py: never let one look like an option.
const field = (v: unknown, re: RegExp, what: string): string => {
  if (typeof v !== 'string' || !re.test(v)) throw new HttpError(400, `bad ${what}`);
  return v;
};
const ID_RE = /^[A-Za-z0-9_][A-Za-z0-9_-]{0,63}$/;
const REV_RE = /^[0-9a-f]{64}$/;
const payloadOf = (r: ScriptReply): ScriptPayload => ({
  script: r.script ?? null, check: r.check ?? null, rev: r.rev ?? null, broken: r.broken ?? null, titles: r.titles ?? {roles: {}, frameworks: {}},
  sources: r.sources ?? {},
});

/** An owner action from the app: the state is saved here; the client sends the chat message afterwards. */
async function act(chat: Deps['chat'], slug: string, cmd: 'choose' | 'approve' | 'edit', args: string[]): Promise<ScriptPayload> {
  await needProject(slug);
  return withSlugLock(slug, async () => {
    await needEditable(slug);
    if (chat.projectBusy(slug)) throw new HttpError(409, 'Chờ trợ lý hoàn tất lượt hiện tại trước khi duyệt.');
    const label = {choose:'Chọn hướng kịch bản', approve:'Duyệt kịch bản', edit:'Chỉnh sửa kịch bản'}[cmd];
    return recordEdit(slug, {label, approved: cmd === 'approve'}, async () => {
      const {code, reply} = await runScript(cmd, slug, args);
      if (code === SCRIPT_CONFLICT) throw new HttpError(409, CONFLICT_MSG);
      if (!reply.ok) throw new HttpError(400, reply.errors?.join(' ') ?? 'Không thực hiện được.');
      return payloadOf(reply);
    });
  });
}

export function scriptRoutes(deps: Deps): Hono {
  const app = new Hono();
  app.get('/projects/:slug/workflow', async c => {
    const slug = c.req.param('slug');
    await needProject(slug);
    return c.json(await workflow(safeJoin('projects', slug)));
  });
  app.get('/projects/:slug/script', async c => {
    const slug = c.req.param('slug');
    await needProject(slug);
    const {reply} = await runScript('show', slug);
    if (!reply.ok) throw new HttpError(500, reply.errors?.join(' ') ?? 'script tool failed');
    return c.json(payloadOf(reply));
  });
  app.post('/projects/:slug/script/choose', async c => {
    const b = await bodyOf(c);
    return c.json(await act(deps.chat, c.req.param('slug'), 'choose', [field(b.id, ID_RE, 'id'), '--rev', field(b.rev, REV_RE, 'rev')]));
  });
  app.post('/projects/:slug/script/edit', async c => {
    const b = await bodyOf(c);
    if (typeof b.value !== 'string' || !b.value.trim() || b.value.length > 8000) throw new HttpError(400, 'Cần nội dung từ 1 đến 8000 ký tự.');
    return c.json(await act(deps.chat, c.req.param('slug'), 'edit', [
      field(b.target, /^(beats|directions)$/, 'target'), field(b.id, ID_RE, 'id'),
      field(b.field, /^(hook|premise|text|onScreen|visual)$/, 'field'), JSON.stringify(b.value),
      '--rev', field(b.rev, REV_RE, 'rev'),
    ]));
  });
  app.post('/projects/:slug/script/approve', async c => {
    const b = await bodyOf(c);
    return c.json(await act(deps.chat, c.req.param('slug'), 'approve', ['--by', 'app', '--rev', field(b.rev, REV_RE, 'rev')]));
  });
  return app;
}
