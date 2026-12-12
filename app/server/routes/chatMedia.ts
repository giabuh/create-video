import {createHash} from 'node:crypto';
import {link, realpath, rm, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {Readable} from 'node:stream';
import type {ReadableStream} from 'node:stream/web';
import {serveStatic} from '@hono/node-server/serve-static';
import {makeCancelSignal, renderStill, selectComposition} from '@remotion/renderer';
import {Hono} from 'hono';
import {safeJoin} from '../paths.ts';
import {CHROMIUM_OPTIONS, getServeUrl} from '../render.ts';
import {readJson} from '../store.ts';
import type {RenderProps} from '../../shared/types.ts';
import {MAX_MEDIA_BYTES, mediaTypes} from '../../src/shell/ChatMediaTypes.ts';
import {imageDir, imageExists, localImageDir, newImageName} from '../chat/images.ts';
import {UUID_RE} from '../chat/service.ts';
import {type Deps, HttpError, needProject, plainName} from './util.ts';

// Check the container signature, not the browser-supplied content type.
function matches(ext: string, header: Buffer): boolean {
  const h = header.toString('latin1');
  switch (ext) {
    case '.pdf': return h.startsWith('%PDF-');
    case '.webm': return header.subarray(0, 4).toString('hex') === '1a45dfa3';
    case '.mp4': case '.m4v': case '.m4a': case '.mov': return h.slice(4, 8) === 'ftyp';
    case '.wav': return h.startsWith('RIFF') && h.slice(8, 12) === 'WAVE';
    case '.ogg': return h.startsWith('OggS');
    case '.flac': return h.startsWith('fLaC');
    case '.aac': return h.startsWith('ADIF') || (header[0] === 255 && (header[1] & 246) === 240);
    case '.mp3': return h.startsWith('ID3') || (header[0] === 255 && (header[1] & 224) === 224);
    default: return false;
  }
}

const tooLarge = () => new HttpError(413, 'Tệp vượt quá 50 MB');

async function* checkedBytes(body: Readable, ext: string) {
  let size = 0;
  let header = Buffer.alloc(0);
  for await (const chunk of body) {
    size += chunk.length;
    if (size > MAX_MEDIA_BYTES) throw tooLarge();
    if (header.length < 12) header = Buffer.concat([header, chunk.subarray(0, 12 - header.length)]);
    yield chunk;
  }
  if (!matches(ext, header)) throw new HttpError(400, 'Nội dung tệp không khớp với định dạng');
}

export function chatMediaRoutes({chat}: Deps): Hono {
  const app = new Hono();
  app.use('/chats/:id/media/*', async (c, next) => {
    const id = c.req.param('id');
    if (!UUID_RE.test(id) || !await chat.get(id)) throw new HttpError(404, 'Không tìm thấy phiên chat');
    await next();
  });
  app.put('/chats/:id/media/:filename', async c => {
    const ext = path.extname(plainName(c.req.param('filename'))).toLowerCase();
    if (!mediaTypes[ext]) throw new HttpError(400, 'Định dạng tệp không được hỗ trợ');
    const body = c.req.raw.body;
    if (Number(c.req.header('content-length')) > MAX_MEDIA_BYTES) throw tooLarge();
    if (!body) throw new HttpError(400, 'Tệp trống');
    const dir = imageDir(c.req.param('id'));
    const name = newImageName(ext);
    const part = path.join(dir, name + '.part');
    if (!await localImageDir(c.req.param('id'), true)) throw new HttpError(404, 'Không tìm thấy thư mục tệp');
    try {
      await writeFile(part, checkedBytes(Readable.fromWeb(body as ReadableStream<Uint8Array>), ext), {flag: 'wx', mode: 0o600});
      await link(part, path.join(dir, name));
    } finally {
      await rm(part, {force: true});
    }
    return c.json({name}, 201);
  });
  app.get('/chats/:id/media/:name', async (c, next) => {
    const {id, name} = c.req.param();
    if (!mediaTypes[path.extname(name)] || !await imageExists(id, name)) throw new HttpError(404, 'Không tìm thấy tệp');
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Cache-Control', 'private, max-age=31536000, immutable');
    const response = await serveStatic({root: imageDir(id), path: name})(c, next);
    response?.headers.set('Content-Type', mediaTypes[path.extname(name)]);
    return response;
  });
  let capturing = false;
  app.post('/projects/:slug/chat-frame/:frame', async c => {
    const {slug, frame: raw} = c.req.param();
    const frame = Number(raw);
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(frame)) throw new HttpError(400, 'Số khung hình không hợp lệ');
    await needProject(slug);
    const file = safeJoin('projects', slug, 'render-props.json');
    if (await realpath(file).catch(() => null) !== file) throw new HttpError(404, 'Chưa có bản xem trước');
    const {data: props} = await readJson<RenderProps>(file);
    const total = Math.ceil(props.totalSeconds * props.fps);
    if (!Number.isSafeInteger(total) || frame >= total) throw new HttpError(400, 'Khung hình nằm ngoài video');
    const hash = c.req.header('X-Preview-Hash');
    if (hash && hash !== createHash('sha256').update(JSON.stringify(props)).digest('hex'))
      throw new HttpError(409, 'Bản xem trước đã thay đổi. Tải lại rồi chụp lại khung hình.');
    if (capturing) throw new HttpError(429, 'Đang chụp khung hình khác. Vui lòng thử lại.');
    capturing = true;
    const {cancel, cancelSignal} = makeCancelSignal();
    const signal = c.req.raw.signal;
    signal.addEventListener('abort', cancel);
    try {
      const serveUrl = await getServeUrl(slug);
      const opts = {serveUrl, inputProps: {...props}, chromiumOptions: CHROMIUM_OPTIONS, timeoutInMilliseconds: 30_000};
      const composition = await selectComposition({...opts, id: 'Reel'});
      signal.throwIfAborted();
      const {buffer} = await renderStill({...opts, composition, frame, cancelSignal, imageFormat: 'png', output: null});
      if (!buffer) throw new Error('Missing PNG');
      c.header('Content-Type', 'image/png');
      c.header('Cache-Control', 'no-store');
      return c.body(new Uint8Array(buffer));
    } catch (e) {
      if (!signal.aborted) console.error('Frame capture failed', e);
      throw new HttpError(422, 'Không chụp được khung hình. Hãy cập nhật bản xem trước rồi thử lại.');
    } finally {
      signal.removeEventListener('abort', cancel);
      capturing = false;
    }
  });
  return app;
}
