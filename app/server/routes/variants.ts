import {writeFile} from 'node:fs/promises';
import {safeJoin} from '../paths.ts';
import {listVersions, readMeta} from '../versions.ts';
import {Hono} from 'hono';
import {modes} from '../../shared/variants.ts';
import type {VariantMode} from '../../shared/variants.ts';
import {withSlugLock} from '../slugLock.ts';
import {describe, addVariants, pageSelection, saveGroup, readGroup, variantGroup, variantRoot} from '../variants.ts';
import {bodyOf, HttpError, needEditable, needProject, type Deps} from './util.ts';

export function variantRoutes({chat, jobs}: Deps) {
  const app = new Hono();
  const path = '/projects/:slug/variants';
  app.get(path, async (c) => c.json(await variantGroup(c.req.param('slug'))));
  app.post(path, async (c) => {
    const slug = c.req.param('slug');
    const b = await bodyOf(c);
    await needProject(slug);
    const root = await variantRoot(slug);
    // Always lock parent before child to serialize edits with local export deletion.
    const mutate = async () => {
      if (root !== slug) await needEditable(slug);
      await needEditable(root);
      const {group, pages} = await readGroup(root);
      if (group.revision !== b.revision) throw new HttpError(409, 'Danh sách đã thay đổi. Hãy xem lại và thử lại.');
      const source = group.variants.find((v) => v.slug === slug);
      if (!source) throw new HttpError(404, 'Không tìm thấy biến thể.');
      const pageIds = pageSelection(b.pageIds, pages);
      if (b.action === 'post') {
        const page = pages.find((p) => p.id === pageIds[0]);
        const {version, date, url} = b;
        if (!page || pageIds.length !== 1 || !source.pageIds.includes(page.id)) throw new HttpError(400, 'Chọn Page đã gán.');
        if (typeof version !== 'string' || !(await listVersions(slug, (await readMeta(slug)).data)).some((v) => v.name === version))
          throw new HttpError(400, 'Bản render không còn trên máy.');
        if (
          typeof date !== 'string' ||
          !/^\d{4}-\d\d-\d\d$/.test(date) ||
          !Number.isFinite(Date.parse(date)) ||
          new Date(date).toISOString().slice(0, 10) !== date
        )
          throw new HttpError(400, 'Ngày đăng không hợp lệ.');
        if (
          url !== undefined &&
          (typeof url !== 'string' ||
            !URL.canParse(url) ||
            new URL(url).protocol !== 'https:' ||
            !/(^|\.)(facebook\.com|fb\.watch|fb\.com)$/.test(new URL(url).hostname))
        )
          throw new HttpError(400, 'Nhập đường dẫn bài đăng Facebook dùng https.');
        // Both the app and CLI count this reservation even after the MP4 and snapshot are removed.
        await writeFile(safeJoin('projects', slug, version + '.facebook'), '', {flag: 'wx'}).catch((e) => {
          if (e.code !== 'EEXIST') throw e;
        });
        group.posts.push({slug, pageId: page.id, pageName: page.name, version, date, url});
        await saveGroup(root, group);
        return c.json({slug});
      }
      if (b.action === 'assign') {
        source.pageIds = pageIds;
        await saveGroup(root, group);
        return c.json({slug});
      }
      if (b.action === 'create' || b.action === 'split') {
        if (b.action === 'split') {
          if (b.mode !== 'quick' || pageIds.length !== 1 || source.pageIds.length < 2 || !source.pageIds.includes(pageIds[0]))
            throw new HttpError(400, 'Chọn một Page đang dùng chung video.');
          source.pageIds = source.pageIds.filter((id) => id !== pageIds[0]);
        }
        if (
          typeof b.mode !== 'string' ||
          !Object.hasOwn(modes, b.mode) ||
          typeof b.name !== 'string' ||
          !b.name.trim() ||
          b.name.length > 100
        )
          throw new HttpError(400, 'Kiểm tra tên và cách tạo biến thể.');
        if (chat.projectBusy(slug) || jobs.hasLive((j) => j.project === slug))
          throw new HttpError(409, 'Đợi bản nguồn hoàn tất tác vụ.');
        if (b.sourceRevision !== undefined && b.sourceRevision !== (await describe(source)).sourceRevision)
          throw new HttpError(409, 'Bản nguồn vừa thay đổi. Đóng cửa sổ và xem lại trước khi tạo.');
        const sets = b.separate === true && pageIds.length > 1 ? pageIds.map((id) => [id]) : [pageIds];
        const name = b.name.trim();
        const slugs = await addVariants(
          root,
          group,
          sets.map((ids, i) => ({
            name: sets.length === 1 ? name : name + ' · ' + (i + 1),
            pageIds: ids,
            mode: b.mode as VariantMode,
            source: slug,
          })),
        );
        return c.json({slug: slugs[0], slugs}, 201);
      }
      throw new HttpError(400, 'Thao tác không hợp lệ.');
    };
    return withSlugLock(root, () => (root === slug ? mutate() : withSlugLock(slug, mutate)));
  });
  return app;
}
