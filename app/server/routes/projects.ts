import {mainProjects, readGroup, variantRoot, pagesOf, planPages, pageSelection} from '../variants.ts';
import {mkdir, readFile, stat, writeFile, rm} from 'node:fs/promises';
import path from 'node:path';
import {Hono} from 'hono';
import {recordEdit} from '../chat/checkpoint.ts';
import {driveName, driveSizes} from '../drive.ts';
import {runDeleteProject} from '../deleteProject.ts';
import {approveCommit} from '../git.ts';
import type {JobCtx, JobQueue} from '../jobs.ts';
import {SLUG_RE, repoRoot, safeJoin, slugify} from '../paths.ts';
import {runPreview} from '../procs.ts';
import {deleteRender, PUBLISHED_MSG, runDriveDelete, UPLOADING_MSG, uploadVersion} from '../publish.ts';
import {withSlugLock} from '../slugLock.ts';
import {checkExport} from '../workflow.ts';
import {readJsonOr, writeJsonAtomic} from '../store.ts';
import {listVersions, projectStatus, readMeta, writeMeta} from '../versions.ts';
import type {Config, DriveStatus, Json, ValidationResult, ProjectDetail, ProjectSummary, RenderProps, Storyboard, Timings} from '../../shared/types.ts';
import {bodyOf, HttpError, isObj, mtimeField, needEditable, needProject, projectSlugs, readConfig, readStoryboard, slugParam} from './util.ts';
import type {Deps, WorkerLike} from './util.ts';

const isRendering = (jobs: JobQueue, slug: string) => jobs.hasLive(j => j.kind === 'render' && j.project === slug);
const versionParam = (v: unknown): string => {
  if (typeof v !== 'string' || !/^reel-v\d+$/.test(v)) throw new HttpError(400, 'bad version');
  return v;
};
const needVersion = async (slug: string, v: string) => {
  const st = await stat(safeJoin('projects', slug, `${v}.mp4`)).catch(() => null);
  if (!st) throw new HttpError(404, 'unknown version');
  return st;
};

async function summarize(jobs: JobQueue, slug: string, config: Config): Promise<ProjectSummary> {
  const sb = await readStoryboard(slug);
  const meta = (await readMeta(slug)).data;
  const versions = await listVersions(slug, meta);
  const timings = (await readJsonOr<Timings | null>(safeJoin('projects', slug, 'timings.json'), null)).data;
  const props = timings ? null : (await readJsonOr<RenderProps | null>(safeJoin('projects', slug, 'render-props.json'), null)).data;
  const first = sb.data.scenes[0];
  return {
    slug, status: meta.deleting ? 'deleting' : projectStatus(versions, meta, isRendering(jobs, slug)), approved: meta.approved, latest: versions[0] ?? null,
    sceneCount: sb.data.scenes.length, totalSeconds: timings?.totalSeconds ?? props?.totalSeconds ?? null,
    mtime: sb.mtime, size: sizeOf(sb.data, config), firstCaption: first?.caption ?? first?.say ?? '', voice: sb.data.voice ?? config.defaults.voice, deleting: meta.deleting ?? null,
  };
}

const isBusy = (jobs: JobQueue, slug: string) => jobs.hasLive(j => (j.kind === 'render' || j.kind === 'publish') && j.project === slug);

const FORMATS: Record<string, {width: number; height: number} | undefined> = {doc: undefined, ngang: {width: 1920, height: 1080}};

/** Same merge order as tools/reel/config.py: config.video, then config.templates.<template>.video, then storyboard.video (only width/height matter). */
const sizeOf = (sb: Storyboard, config: Config) => {
  const t = (config.templates?.[sb.template ?? config.defaults.template] as {video?: Json} | undefined)?.video;
  const v = {...config.video, ...t, ...(sb.video as Json | undefined)} as {width: unknown; height: unknown};
  return {width: typeof v.width === 'number' ? v.width : config.video.width, height: typeof v.height === 'number' ? v.height : config.video.height};
};

const VALIDATE_WAIT_MS = 5000;
/** Python validator through the worker. null = unavailable (worker busy with a voice job, down or erroring): saving must not depend on it. */
async function validateVia(worker: WorkerLike, slug: string, storyboard?: unknown): Promise<ValidationResult | null> {
  const timeout = new Promise<null>(r => setTimeout(() => r(null), VALIDATE_WAIT_MS).unref());
  const r = await Promise.race([worker.request('validate', {slug, ...(storyboard !== undefined && {storyboard})}), timeout]).catch(() => null);
  if (!r || !r.ok || !Array.isArray(r.errors) || !Array.isArray(r.warnings)) return null;
  return {errors: r.errors as string[], warnings: r.warnings as string[]};
}

const optStr = (v: unknown, what: string): string | undefined => {
  if (v === undefined) return undefined;
  if (typeof v !== 'string' || !SLUG_RE.test(v)) throw new HttpError(400, `bad ${what}`);
  return v;
};

export function projectRoutes({jobs, worker, chat}: Deps): Hono {
  const app = new Hono();
  app.get('/projects', async c => {
    const config = await readConfig();
    const slugs = await mainProjects(await projectSlugs().catch(() => []));
    const res = await Promise.all(slugs.map(slug => summarize(jobs, slug, config).catch((e: Error) => { console.warn(`skip project ${slug}: ${e.message}`); return null; })));
    const out = res.filter((s): s is ProjectSummary => s !== null);
    return c.json(out.sort((a, b) => b.mtime - a.mtime));
  });

  app.post('/projects', async c => {
    const b = await bodyOf(c);
    if (typeof b.name !== 'string' || !/[\p{L}\p{N}]/u.test(b.name)) throw new HttpError(400, 'bad name');
    const slug = slugify(b.name);
    slugParam(slug, 'name');
    const sb: Storyboard = {scenes: []};
    if (b.kind !== undefined && b.kind !== 'ad' && b.kind !== 'knowledge') throw new HttpError(400, 'Loại video không hợp lệ (ad hoặc knowledge)');
    const kind = b.kind as 'ad' | 'knowledge' | undefined;
    // one or the other: with both, the template would keep its own frame while the kind lifts the landscape guard below
    if (kind && b.template !== undefined) throw new HttpError(400, 'Chỉ gửi loại video hoặc mẫu, không gửi cả hai');
    // a kind always starts on the internal "free" frame; legacy bodies (tests, variants) still send a template
    const template = optStr(b.template, 'template') ?? (kind ? 'free' : undefined), videoStyle = optStr(b.videoStyle, 'videoStyle'), brand = optStr(b.brand, 'brand'), voice = optStr(b.voice, 'voice');
    if (template) sb.template = template;
    if (brand) sb.brand = brand;
    if (voice) sb.voice = voice;
    if (videoStyle) sb.videoStyle = videoStyle;
    if (b.format !== undefined) {
      if (typeof b.format !== 'string' || !Object.hasOwn(FORMATS, b.format)) throw new HttpError(400, 'Khổ video không hợp lệ (doc hoặc ngang)');
      const size = FORMATS[b.format];
      if (size) {
        if (!kind && template !== 'explainer') throw new HttpError(400, 'Chỉ mẫu explainer mới chọn được khổ ngang');
        sb.video = size;
      }
    }
    if (b.targetSeconds !== undefined) {
      if (typeof b.targetSeconds !== 'number' || !(b.targetSeconds > 0) || b.targetSeconds > 600) throw new HttpError(400, 'bad targetSeconds');
      sb.targetSeconds = b.targetSeconds;
    }
    const resolvedBrand=brand??(await readConfig()).defaults.brand;
    const pages=b.pageIds===undefined?[]:await pagesOf(resolvedBrand);
    const pageIds=pageSelection(b.pageIds??[],pages);
    sb.pageLogo=pages.find(p=>p.id===pageIds[0])?.logo;
    if(pageIds.length) sb.brand=resolvedBrand;
    const dir = safeJoin('projects', slug);
    await mkdir(safeJoin('projects'), {recursive: true});
    await mkdir(dir).catch(e => { throw (e as NodeJS.ErrnoException).code === 'EEXIST' ? new HttpError(409, 'project exists') : e; });
    try {
      await writeFile(safeJoin('projects', slug, 'storyboard.json'), JSON.stringify(sb, null, 2) + '\n', {flag: 'wx'});
      // a new video starts at the script: the agent fills this in, prepare() refuses voice until it is approved
      await writeFile(safeJoin('projects', slug, 'script.json'), JSON.stringify({version: 1, status: 'brief', ...(kind && {kind})}, null, 2) + '\n', {flag: 'wx'});
      if(pageIds.length) await planPages(slug,resolvedBrand,pageIds,pages);
    } catch(error) {
      await rm(dir,{recursive:true,force:true});
      throw error;
    }
    return c.json(await summarize(jobs, slug, await readConfig()), 201);
  });

  app.get('/projects/:slug', async c => {
    const slug = c.req.param('slug');
    await needProject(slug);
    const f = (n: string) => safeJoin('projects', slug, n);
    const storyboard = await readStoryboard(slug);
    const timings = (await readJsonOr<Timings | null>(f('timings.json'), null)).data;
    const renderProps = (await readJsonOr<RenderProps | null>(f('render-props.json'), null)).data;
    const meta = (await readMeta(slug)).data;
    const versions = await listVersions(slug, meta);
    const config = await readConfig();
    const stale = renderProps
      ? storyboard.data.scenes.filter(s => s.say?.trim() && !renderProps.scenes.find(r => r.id === s.id)?.voice).map(s => s.id)
      : [];
    const detail: ProjectDetail = {
      slug, storyboard, timings, renderProps, stale, versions, meta, size: sizeOf(storyboard.data, config),
      status: projectStatus(versions, meta, isRendering(jobs, slug)),
    };
    return c.json(detail);
  });

  app.put('/projects/:slug/storyboard', async c => {
    const slug = c.req.param('slug');
    await needProject(slug);
    await needEditable(slug);
    const b = await bodyOf(c);
    if (!isObj(b.storyboard) || !Array.isArray(b.storyboard.scenes)) throw new HttpError(400, 'storyboard.scenes must be an array');
    const baseMtime = mtimeField(b.baseMtime);
    const v = await validateVia(worker, slug, b.storyboard);
    let warnings = v?.warnings ?? [];
    if (v?.errors.length) {
      // only errors the stored storyboard did not already have block the save: an old project stays editable
      const base = await validateVia(worker, slug);
      const old = new Set(base?.errors);
      const fresh = base ? v.errors.filter(e => !old.has(e)) : []; // no baseline (worker busy/down): cannot tell old from new, do not block
      if (fresh.length) throw new HttpError(400, `Storyboard có lỗi, chưa lưu:\n- ${fresh.join('\n- ')}`, {...v, errors: fresh});
      warnings = [...v.errors, ...warnings];
    }
    const mtime = await withSlugLock(slug, async () => {
      await needProject(slug);
      await needEditable(slug);
      if(chat.projectBusy(slug)) throw new HttpError(423,'Đợi trợ lý hoàn tất để lưu thay đổi.');
      const mtime=await recordEdit(slug, {label: 'Sửa phân cảnh', group: 'storyboard'},
        () => writeJsonAtomic(safeJoin('projects', slug, 'storyboard.json'), b.storyboard, baseMtime));
      if (typeof b.chatId === 'string') await chat.edited(slug,b.chatId);
      return mtime;
    });
    return c.json({mtime, warnings});
  });

  // Video style of this video. Its own edit point in the project history; the Editor adopts the new file as one undo step.
  app.put('/projects/:slug/video-style', async c => {
    const slug = c.req.param('slug');
    await needProject(slug);
    await needEditable(slug);
    const {videoStyle} = await bodyOf(c);
    const known: unknown = await readFile(path.join(repoRoot(), 'studio/src/styles/styles.json'), 'utf8').then(JSON.parse).catch((e: Error) => {
      console.error('video-style: styles.json:', e.message);
      throw new HttpError(500, 'Chưa đọc được danh sách phong cách.');
    });
    if (typeof videoStyle !== 'string' || !Array.isArray(known) || !known.some(s => isObj(s) && s.id === videoStyle)) throw new HttpError(400, 'Phong cách này không có trong danh sách.');
    const mtime = await withSlugLock(slug, async () => {
      await needProject(slug);
      await needEditable(slug);
      if (chat.projectBusy(slug)) throw new HttpError(423, 'Đợi trợ lý hoàn tất để lưu thay đổi.');
      const cur = await readStoryboard(slug);
      if (cur.data.videoStyle === videoStyle) return cur.mtime;
      return recordEdit(slug, {label: 'Đổi phong cách video'},
        () => writeJsonAtomic(safeJoin('projects', slug, 'storyboard.json'), {...cur.data, videoStyle}, cur.mtime));
    });
    return c.json({mtime, videoStyle});
  });

  // the file on disk (used after an external/AI change)
  app.get('/projects/:slug/validate', async c => {
    const slug = c.req.param('slug');
    await needProject(slug);
    return c.json(await validateVia(worker, slug) ?? {errors: [], warnings: []});
  });

  app.post('/projects/:slug/preview', async c => {
    const slug = c.req.param('slug');
    await needProject(slug);
    await needEditable(slug);
    return c.json(await runPreview(slug));
  });

  app.post('/projects/:slug/voice', async c => {
    const slug = c.req.param('slug');
    await needProject(slug);
    await needEditable(slug);
    return c.json(jobs.enqueue({
      kind: 'voice', lane: 'gpu', label: `Tạo giọng ${slug}`, project: slug, cancellable: false,
      run: ctx => withSlugLock(slug, () => prepare(worker, slug, ctx)),
    }), 202);
  });

  app.post('/projects/:slug/render', async c => {
    const slug = c.req.param('slug');
    await needProject(slug);
    await needEditable(slug);
    const {reviewedRevision} = c.req.raw.body ? await bodyOf(c) : {};
    if (reviewedRevision !== undefined) {
      if (typeof reviewedRevision !== 'string' || !/^[a-f0-9]{64}$/.test(reviewedRevision))
        throw new HttpError(400, 'Mã bản nháp không hợp lệ.');
      const checked = await checkExport(safeJoin('projects', slug)).catch((error: Error) => {
        throw new HttpError(409, error.message);
      });
      if (checked.revision !== reviewedRevision) throw new HttpError(409, 'Bản nháp đã thay đổi. Hãy xem lại trước khi xuất.');
      if (chat.projectBusy(slug) || jobs.hasLive(j => j.project === slug && ['voice', 'render', 'delete-project'].includes(j.kind)))
        throw new HttpError(409, 'Đang xử lý video này. Hãy chờ hoàn tất.');
    }
    return c.json(jobs.enqueue({
      kind: 'render', lane: 'render', label: `Render ${slug}`, project: slug, cancellable: true,
      run: async ctx => (await import('../render.ts')).renderVersion(slug, ctx, worker as never, reviewedRevision),
    }), 202);
  });

  const enqueuePublish = (slug: string, version: string, name: string, repush = false) => jobs.enqueue({
    kind: 'publish', lane: 'io', label: `Đẩy ${version} lên Drive`, project: slug, ref: version, cancellable: true,
    run: async ctx => { await uploadVersion(slug, version, name, ctx, {unique: false, repush}); },
  });
  const enqueueDriveDelete = (slug: string, version: string) => jobs.enqueue({
    kind: 'drive-delete', lane: 'io', label: `Xoá ${version} trên Drive`, project: slug, ref: version, cancellable: false,
    run: async ctx => { await runDriveDelete(slug, version, ctx); },
  });
  const driveBusy = (slug: string, version: string) => jobs.hasLive(j => (j.kind === 'publish' || j.kind === 'drive-delete') && j.project === slug && j.ref === version);
  const needNotPublished = (meta: {published?: Record<string, {state: string}>}, version: string) => {
    const st = meta.published?.[version]?.state;
    if (st === 'done') throw new HttpError(409, PUBLISHED_MSG);
    if (st === 'uploading') throw new HttpError(409, UPLOADING_MSG);
  };
  const nameOf = (slug: string, version: string, raw: unknown): string => {
    if (raw !== undefined && typeof raw !== 'string') throw new HttpError(400, 'bad name');
    try { return driveName(raw ?? `${slug}-${version}`); } catch { throw new HttpError(400, 'bad name'); }
  };

  app.post('/projects/:slug/approve', async c => {
    const slug = c.req.param('slug');
    await needProject(slug);
    await needEditable(slug);
    const b = await bodyOf(c);
    const version = versionParam(b.version);
    const name = nameOf(slug, version, b.name);
    const res = await withSlugLock(slug, () => recordEdit(slug, {label: `Duyệt ${version}`, approved: true}, async () => {
      await needVersion(slug, version);
      const prev = (await readMeta(slug)).data;
      needNotPublished(prev, version);
      if (prev.renders[version]?.kind === 'draft') throw new HttpError(400, 'Bản nháp cũ không duyệt được');
      const meta = {...prev, approved: version};
      await writeMeta(slug, meta); // approveCommit needs project.json on disk
      try { return {meta, commit: await approveCommit(slug, version)}; } catch (e) { // restore only `approved`; renders may have changed
        const now = (await readMeta(slug)).data;
        await writeMeta(slug, {...now, approved: prev.approved});
        throw e;
      }
    }));
    return c.json({...res, job: enqueuePublish(slug, version, name)});
  });

  app.post('/projects/:slug/publish', async c => {
    const slug = c.req.param('slug');
    await needProject(slug);
    await needEditable(slug);
    const b = await bodyOf(c);
    const version = versionParam(b.version);
    const name = nameOf(slug, version, b.name);
    const meta = (await readMeta(slug)).data;
    if (meta.approved !== version) throw new HttpError(409, 'not approved');
    if (driveBusy(slug, version)) throw new HttpError(409, UPLOADING_MSG);
    const rec = meta.published?.[version];
    if (rec?.state !== 'done') {
      needNotPublished(meta, version);
      return c.json(enqueuePublish(slug, version, name), 202);
    }
    // done record: only re-push when Drive no longer has the right file
    const local = await needVersion(slug, version);
    const sizes = await driveSizes().catch(e => { throw new HttpError(502, (e as Error).message); });
    if (sizes.get(rec.name) === local.size) throw new HttpError(409, PUBLISHED_MSG);
    return c.json(enqueuePublish(slug, version, rec.name, true), 202);
  });

  app.delete('/projects/:slug/renders/:version', async c => {
    const slug = c.req.param('slug'), version = c.req.param('version');
    await needProject(slug);
    await needEditable(slug);
    versionParam(version);
    await needVersion(slug, version);
    const meta = (await readMeta(slug)).data;
    if (meta.approved === version && meta.published?.[version]?.state !== 'done') throw new HttpError(409, 'Bản đã duyệt chưa lên Drive');
    if (isBusy(jobs, slug)) throw new HttpError(409, 'Đang render hoặc đẩy lên Drive');
    const {driveName: onDrive} = await deleteRender(slug, version, {drive: c.req.query('drive') === '1'});
    return c.json(onDrive && !driveBusy(slug, version) ? {driveJob: enqueueDriveDelete(slug, version)} : {}); // a queued drive-delete already covers it
  });

  app.post('/projects/:slug/drive-delete', async c => {
    const slug = c.req.param('slug');
    await needProject(slug);
    await needEditable(slug);
    const b = await bodyOf(c);
    const version = versionParam(b.version);
    if ((await readMeta(slug)).data.published?.[version]?.state !== 'done') throw new HttpError(404, 'Không có bản đã lên Drive');
    if (driveBusy(slug, version)) throw new HttpError(409, UPLOADING_MSG);
    return c.json(enqueueDriveDelete(slug, version), 202);
  });

  app.get('/projects/:slug/drive', async c => {
    const slug = c.req.param('slug');
    await needProject(slug);
    const published = (await readMeta(slug)).data.published ?? {};
    const out: DriveStatus = {checkedAt: Date.now(), error: null, versions: {}, orphans: []};
    let sizes: Map<string, number>;
    try { sizes = await driveSizes(); } catch (e) { return c.json({...out, error: (e as Error).message}); }
    for (const [v, rec] of Object.entries(published)) {
      if (rec.state !== 'done') continue;
      const local = await stat(safeJoin('projects', slug, `${v}.mp4`)).catch(() => null);
      const size = sizes.get(rec.name);
      out.versions[v] = size === undefined ? 'missing' : local && local.size !== size ? 'mismatch' : 'ok';
      if (!local) out.orphans.push({version: v, name: rec.name, at: rec.at, onDrive: size !== undefined});
    }
    return c.json(out);
  });

  const hasJob = (slug: string) => jobs.hasLive(j => j.project === slug);

  app.delete('/projects/:slug', async c => {
    const slug = c.req.param('slug');
    await needProject(slug);
    const b = await c.req.json().catch(() => ({}));
    if (hasJob(slug)) throw new HttpError(409, 'Dự án đang có tác vụ chạy');
    const meta = (await readMeta(slug)).data;
    let uploads: string[] = isObj(b) && b.upload !== undefined ? (b.upload as string[]) : meta.deleting?.uploads ?? [];
    if (!Array.isArray(uploads) || uploads.some(v => typeof v !== 'string' || !/^reel-v\d+$/.test(v))) throw new HttpError(400, 'bad upload');
    uploads = [...new Set(uploads)];
    for (const v of uploads) if (!(await stat(safeJoin('projects', slug, `${v}.mp4`)).catch(() => null))) throw new HttpError(400, 'bad upload');
    await withSlugLock(slug, async () => {
      if (await variantRoot(slug)!==slug || (await readGroup(slug)).group.variants.length>1) throw new HttpError(409,'Dự án có các biến thể liên kết. Không thể xoá riêng.');
      const cur = (await readMeta(slug)).data;
      await writeMeta(slug, {...cur, deleting: {uploads, state: 'uploading'}});
    });
    return c.json(jobs.enqueue({
      kind: 'delete-project', lane: 'io', label: `Xoá dự án ${slug}`, project: slug, cancellable: false,
      run: async ctx => { await runDeleteProject(slug, ctx); },
    }), 202);
  });

  app.post('/projects/:slug/delete-cancel', async c => {
    const slug = c.req.param('slug');
    await needProject(slug);
    if (jobs.hasLive(j => j.kind === 'delete-project' && j.project === slug)) throw new HttpError(409, 'Đang xoá dự án');
    await withSlugLock(slug, async () => {
      const {deleting: _d, ...rest} = (await readMeta(slug)).data;
      await writeMeta(slug, rest);
    });
    return c.json({ok: true});
  });
  return app;
}

async function prepare(worker: WorkerLike, slug: string, ctx: JobCtx) {
  ctx.progress(null, 'Tạo giọng');
  const r = await worker.request('prepare', {project: slug}, (d, t, l) => ctx.progress(t ? d / t : null, l ? `Tạo giọng ${l}` : 'Tạo giọng'));
  if (!r.ok) throw new Error((r.errors ?? []).join('\n') || 'prepare failed');
  return r;
}
