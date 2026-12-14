import {useEffect, useRef, useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import type {SceneTemplate} from '../../../shared/sceneTemplates.ts';
import type {Storyboard} from '../../../shared/types.ts';
import {qk, useSceneTemplates} from '../../api/hooks.ts';
import {Button, Dialog} from '../../ui/index.ts';
import {missingIds, pendingTemplates, usedTemplateIds, type PendingTemplates, type TemplateLibrary} from './sceneTemplateUse.ts';
import s from './ExportConfirm.module.css';

/** The scene library for these storyboards, read only when one of them uses a scene template. A used id missing from the
 *  cached list (made after it was read) makes it read the list once more; only ids still missing after that are `absent`. */
export function useTemplateLibrary(storyboards: readonly (Storyboard | undefined)[]): TemplateLibrary & {retry(): void} {
  const used = new Set(storyboards.flatMap((sb) => (sb ? [...usedTemplateIds(sb)] : [])));
  const {data, isError, isFetching, refetch} = useSceneTemplates(used.size > 0);
  // how many times the list has been read; a read counts for an id only when it came after the id was first found missing
  const reads = useQueryClient().getQueryState(qk.sceneTemplates)?.dataUpdateCount ?? 0;
  const seen = useRef(new Map<string, number>());
  const missing = data ? missingIds(used, data) : [];
  for (const id of seen.current.keys()) if (!missing.includes(id)) seen.current.delete(id);
  for (const id of missing) if (!seen.current.has(id)) seen.current.set(id, reads);
  // while a read is running an id may be about to appear (its folder was just made): nothing counts as absent until it ends
  const absent = new Set(isFetching ? [] : missing.filter((id) => reads > seen.current.get(id)!));
  const stale = !isFetching && missing.length > absent.size;
  useEffect(() => { if (stale && !isFetching && !isError) void refetch(); }, [stale, isFetching, isError, refetch]);
  return {data, isError, absent, retry: () => void refetch()};
}

/** The pending scene templates this video uses. */
export function usePendingTemplates(sb: Storyboard | undefined): PendingTemplates & {retry(): void} {
  const library = useTemplateLibrary([sb]);
  return {...pendingTemplates(sb, library), retry: library.retry};
}

/** The list an export confirmation shows: these pending scene templates are accepted into the library when the render ends. */
export function FreshTemplates({list, lead, hint = 'Chưa ưng mẫu nào? Bấm Huỷ, mở cảnh dùng mẫu đó rồi bấm “Loại mẫu này”.'}: {
  list: SceneTemplate[]; lead?: boolean; hint?: string;
}): React.JSX.Element {
  return (
    <div className={s.fresh}>
      <p>{lead ? `Video này dùng ${list.length} mẫu cảnh mới. ` : ''}Khi render xong, các mẫu này được duyệt vào thư viện để dùng cho những video sau:</p>
      <ul>{list.map((t) => <li key={t.id}>{t.title}</li>)}</ul>
      <p className={s.hint}>{hint}</p>
    </div>
  );
}

/** Every Render button of one video: export accepts the pending scene templates the video uses, so the creator sees them
 *  first, and the export waits until that list is known (or asks, saying it could not be loaded). `stale`: scenes whose
 *  voice the render will make first. `ask` starts the export directly when there is nothing to show. */
export function useExportConfirm({storyboard, stale, start}: {storyboard: Storyboard | undefined; stale: string[]; start(): void}): {
  ask(): void; dialog: React.JSX.Element;
} {
  const pending = usePendingTemplates(storyboard);
  // 'wait': clicked while the list was loading with nothing else to ask; 'ask': the creator decides in the dialog
  const [asked, setAsked] = useState<false | 'wait' | 'ask'>(false);
  const needed = stale.length > 0 || pending.state === 'loading' || pending.state === 'failed' || pending.list.length > 0;
  const startRef = useRef(start);
  startRef.current = start;
  // only the click that waited for the list goes on by itself, and only when the list holds nothing new
  useEffect(() => {
    if (asked !== 'wait' || pending.state === 'loading') return;
    if (needed) { setAsked('ask'); return; }
    setAsked(false);
    startRef.current();
  }, [asked, pending.state, needed]);
  const go = () => { setAsked(false); start(); };
  const n = pending.list.length;
  const dialog = (
    <Dialog open={!!asked} onOpenChange={(o) => { if (!o) setAsked(false); }} size="sm"
      title={stale.length ? 'Tạo giọng trước khi render?' : n ? 'Render với mẫu cảnh mới?' : 'Render video này?'}
      description={stale.length ? `Hệ thống sẽ tạo giọng cho ${stale.length} cảnh rồi xuất một bản video mới. Mở Bản render để xem video sau khi hoàn tất.`
        : n ? `Video này dùng ${n} mẫu cảnh mới.` : undefined}
      footer={<>
        {/* focus lands here, not on the close button whose tooltip would cover the corner */}
        <Button variant="ghost" data-autofocus onClick={() => setAsked(false)}>Huỷ</Button>
        <Button variant="primary" disabled={pending.state === 'loading'} onClick={go}>{stale.length ? 'Tạo giọng và render' : 'Render'}</Button>
      </>}>
      {pending.state === 'loading' && <p className={s.note} role="status">Đang tải danh sách mẫu cảnh mới của video này…</p>}
      {pending.state === 'failed' && (
        <div className={s.note} role="alert">
          <span>Chưa tải được danh sách mẫu cảnh mới của video này. Nếu render, các mẫu cảnh mới trong video sẽ được duyệt vào thư viện.</span>
          <Button size="sm" onClick={pending.retry}>Thử lại</Button>
        </div>
      )}
      {n > 0 && <FreshTemplates list={pending.list} lead={stale.length > 0} />}
    </Dialog>
  );
  const ask = () => {
    if (!needed) start();
    else setAsked(pending.state === 'loading' && !stale.length ? 'wait' : 'ask');
  };
  return {ask, dialog};
}
