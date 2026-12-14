import {useEffect, useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {Pencil, Plus} from 'lucide-react';
import type {BrandPage} from '../../../shared/pages.ts';
import type {BrandSummary} from '../../../shared/types.ts';
import {IMAGE_EXTS} from '../../../shared/exts.ts';
import {qk, useSaveBrand} from '../../api/hooks.ts';
import {Button, Dialog, DropZone, Field, Input, toast} from '../../ui/index.ts';
import s from './Settings.module.css';

export function BrandPages({summary, disabled}: {summary: BrandSummary; disabled: boolean}) {
  const [editing, setEditing] = useState<{page: BrandPage; trigger: HTMLButtonElement} | null>(null);
  const pages = summary.brand.pages ?? [];
  return (
    <section className={s.pages} aria-label="Trang Facebook">
      <div className={s.head}>
        <h3>Trang Facebook</h3>
        <Button size="sm" disabled={disabled} icon={<Plus size={16} aria-hidden />} onClick={e => setEditing({page: {id: crypto.randomUUID(), name: ''}, trigger: e.currentTarget})}>Thêm Page</Button>
      </div>
      {pages.length === 0 && <span className={s.muted}>Lưu đối tượng và thông tin liên hệ của từng Page để dùng cho nhiều dự án.</span>}
      {pages.map(p => (
        <button key={p.id} type="button" className={s.item} disabled={disabled} aria-label={`Sửa Page ${p.name}`} onClick={e => setEditing({page: p, trigger: e.currentTarget})}>
          {p.logo && <img className={s.pageLogo} src={`/brands/${summary.id}/${encodeURIComponent(p.logo)}`} alt="" />}
          <span className={s.pageName}>{p.name}{p.audience && <span className={s.muted}>{p.audience}</span>}</span>
          <Pencil size={16} aria-hidden />
        </button>
      ))}
      {editing && <PageDialog summary={summary} initial={editing.page} close={() => {
        setEditing(null);
        requestAnimationFrame(() => editing.trigger.focus());
      }} />}
    </section>
  );
}

function PageDialog({summary, initial, close}: {summary: BrandSummary; initial: BrandPage; close(): void}) {
  const [page, setPage] = useState(initial);
  const [base] = useState(summary);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = useSaveBrand();
  const qc = useQueryClient();
  const {id, brand, mtime} = base;
  const pages = brand.pages ?? [];
  const editing = pages.some(p => p.id === page.id);
  const logo = preview ?? (page.logo && `/brands/${id}/${encodeURIComponent(page.logo)}`);
  useEffect(() => {
    if (!file) { setPreview(undefined); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const submit = async () => {
    if (busy || !page.name.trim()) return;
    setBusy(true);
    setError('');
    try {
      const next = {...page, name: page.name.trim(), phone: page.phone?.trim() || undefined,
        audience: page.audience?.trim() || undefined, style: page.style?.trim() || undefined};
      if (file) {
        const r = await fetch(`/api/brands/${id}/page-logos/${encodeURIComponent(file.name)}`, {method: 'PUT', body: file});
        if (!r.ok) throw new Error('Không tải được logo. Hãy chọn lại ảnh.');
        next.logo = (await r.json()).logo;
        setPage(next);
        setFile(undefined);
      }
      const updated = editing ? pages.map(p => p.id === page.id ? next : p) : [...pages, next];
      await save.mutateAsync({id, baseMtime: mtime, brand: {...brand, pages: updated}});
      void qc.invalidateQueries({queryKey:['variants']});
      toast({title: 'Đã lưu Page', tone: 'success'});
      close();
    } catch (e) {
      if (e instanceof Error && 'status' in e && e.status === 409) {
        await qc.invalidateQueries({queryKey: qk.brands});
        setError('Thương hiệu vừa thay đổi. Đóng cửa sổ này rồi mở lại Page để chỉnh sửa.');
      } else setError(e instanceof Error ? e.message : 'Không lưu được Page. Hãy thử lại.');
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) close(); }} title={editing ? 'Sửa Page' : 'Thêm Page'}
      description="Để trống số điện thoại hoặc logo để dùng thông tin của thương hiệu."
      footer={<>
        <Button variant="ghost" disabled={busy} onClick={close}>Huỷ</Button>
        <Button variant="primary" type="submit" form="page-editor" loading={busy} loadingText="Đang lưu…" disabled={!page.name.trim()}>Lưu Page</Button>
      </>}>
      <form id="page-editor" onSubmit={e => { e.preventDefault(); void submit(); }}>
        <fieldset className={s.pageFields} disabled={busy}>
          <Field label="Tên Page"><Input required autoFocus value={page.name} onChange={e => setPage({...page, name: e.target.value})} /></Field>
          <Field label="Đối tượng"><Input value={page.audience ?? ''} onChange={e => setPage({...page, audience: e.target.value})} /></Field>
          <Field label="Phong cách"><Input value={page.style ?? ''} onChange={e => setPage({...page, style: e.target.value})} /></Field>
          <Field label="Số điện thoại" hint="Chỉ tự điền vào video khi số đã được xác nhận trong hồ sơ thương hiệu."><Input type="tel" placeholder={brand.cta?.phone} value={page.phone ?? ''} onChange={e => setPage({...page, phone: e.target.value})} /></Field>
          <DropZone compact multiple={false} accept={IMAGE_EXTS} title="Logo Page" buttonLabel={logo ? 'Đổi logo' : 'Tải logo'}
            icon={logo && <img className={s.logoImg} src={logo} alt="Logo Page" />} onFiles={files => setFile(files[0])}>
            {logo && <Button size="sm" variant="ghost" onClick={() => { setFile(undefined); setPage({...page, logo: undefined}); }}>Dùng mặc định</Button>}
          </DropZone>
          {error && <span role="alert">{error}</span>}
        </fieldset>
      </form>
    </Dialog>
  );
}
