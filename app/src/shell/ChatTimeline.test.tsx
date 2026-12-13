// @vitest-environment jsdom
import {act, type ComponentProps} from 'react';
import {createRoot, type Root} from 'react-dom/client';
import {MemoryRouter} from 'react-router';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import type {ChatEvent} from '../../shared/types.ts';
import {ChatTimeline} from './ChatTimeline.tsx';

let root: Root;
let log: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  log = document.body.appendChild(document.createElement('div'));
  root = createRoot(log);
});
afterEach(() => {
  act(() => root.unmount());
  log.remove();
  vi.unstubAllGlobals();
});

const user: ChatEvent = {kind: 'user', text: 'Xem ảnh', account: 'studio', at: Date.now(), images: ['shot.png']};
function show(events: ChatEvent[], props: Partial<ComponentProps<typeof ChatTimeline>> = {}) {
  act(() => root.render(<ChatTimeline chatId="a" engine="codex" events={events} running verbose={false} draft="" output={{}}
    onAnswer={async () => {}} onFork={() => {}} media={name => <img src={name} alt="Ảnh đính kèm" />}
    checkpoint={(id, files) => <a href={id}>{files.join(', ')}</a>} {...props} />));
}

it('links messages to the target variant and avoids jumping to a different video with a matching scene id', () => {
  const jump = vi.fn();
  const events: ChatEvent[] = [
    {...user, slug: 'a', text: '[cảnh intro]'},
    {...user, slug: 'b', text: '[cảnh intro]'},
    {...user, slug: 'b', overview: true},
    {...user, text: '[cảnh legacy]'},
  ];
  act(() => root.render(<MemoryRouter><ChatTimeline chatId="chat" engine="codex" events={events}
    running={false} verbose={false} draft="" output={{}} onAnswer={async () => {}} onFork={() => {}}
    media={() => null} checkpoint={() => null} jump={jump} activeSlug="b" projectRoot="a" variantNames={{a:'Gốc', b:'Khai giảng'}} />
  </MemoryRouter>));
  expect(log.querySelector('a[href="/p/b"]')?.textContent).toBe('Khai giảng');
  expect(log.textContent?.match(/Mở cảnh/g)).toHaveLength(1);
  expect(log.textContent).toContain('Tổng quan');
});

it('preserves legacy messages, renders attachments and forks at the original inclusive index', () => {
  const onFork = vi.fn();
  show([user, {kind: 'usage', input: 10}, {kind: 'text', text: '**Đã sửa**'},
    {kind: 'checkpoint', id: 'c', files: ['video.tsx']}, {kind: 'done', costUsd: null, durationMs: 61000}],
    {onFork, running: false, draft: 'bản nháp cũ'});
  expect(log.querySelector('img')?.getAttribute('src')).toBe('shot.png');
  expect(log.querySelector('time')).toBeTruthy();
  expect(log.querySelector('[data-msg] [data-body] strong')?.textContent).toBe('Đã sửa');
  expect(log.querySelectorAll('[aria-label="Sao chép"]')).toHaveLength(2);
  expect(log.textContent).toContain('video.tsx');
  expect(log.textContent).toContain('1 phút 1 giây');
  expect(log.textContent).not.toContain('bản nháp cũ');
  log.querySelectorAll<HTMLButtonElement>('[aria-label="Tách nhánh từ đây"]')[1].click();
  expect(onFork).toHaveBeenCalledWith(2);
});

it('expands live activity in place and keeps the final result when a tool finishes', () => {
  const events: ChatEvent[] = [user, {kind: 'tool', id: 't', name: 'Bash', summary: 'ls projects', status: 'running', detail: 'ls projects -a'}];
  show(events, {verbose:true, output: {t: 'đang đọc'}, draft: '**Đợi chút**'});
  expect(log.querySelector('strong')?.textContent).toBe('Đợi chút');
  expect(log.textContent).toContain('Bash: ls projects');
  const row = log.querySelector<HTMLButtonElement>('[aria-expanded="true"]')!;
  act(() => row.click());
  expect(row.getAttribute('aria-expanded')).toBe('false');
  act(() => row.click());
  expect(log.textContent).toContain('ls projects -a');
  expect(log.textContent).toContain('đang đọc');
  show([...events, {kind: 'tool', name: 'Bash', summary: 'ls projects', id: 't', output: 'video-01', status: 'done', durationMs: 800}],
    {verbose:true,output: {t: 'đang đọc'}});
  expect(log.textContent?.match(/Bash: ls projects/g)).toHaveLength(1);
  expect(row.getAttribute('aria-expanded')).toBe('true');
  expect(log.textContent).toContain('video-01');
  expect(log.textContent).toContain('800 ms');
  expect(log.textContent).not.toContain('đang đọc');
  show([{kind: 'tool', name: 'Read', summary: 'a.ts', id: 'b'}, {kind: 'output', id: 'b', text: 'xin chào'}], {verbose: true});
  expect(log.querySelector('[aria-expanded="true"]')).toBeTruthy();
  expect(log.textContent).toContain('xin chào');
});

it('shows only the latest plan per turn, including follow-ups, and retains interruptions and limits', () => {
  show([user, {kind: 'plan', steps: [{text: 'Bản cũ', status: 'pending'}]},
    {...user, followup: true}, {kind: 'notice', text: 'Đã nhận yêu cầu'},
    {kind: 'plan', steps: [{text: 'Cắt cảnh', status: 'done'}]},
    {kind: 'error', message: 'LIMIT', limit: {account: 'claude', resetsAt: 1800000000}},
    user, {kind: 'plan', steps: [{text: 'Chọn nhạc', status: 'running'}]}], {running: false});
  expect(log.textContent).not.toContain('Bản cũ');
  for (const text of ['Cắt cảnh', 'Đã nhận yêu cầu', 'Chọn nhạc', 'claude hết limit (reset', 'Chọn tài khoản khác', 'bị ngắt']) {
    expect(log.textContent).toContain(text);
  }
  show([{kind: 'error', message: 'Đã dừng'}], {running: false});
  expect(log.querySelector('[role="alert"]')?.textContent).toContain('Đã dừng');
});

function button(label: string) {
  const found = Array.from(log.querySelectorAll('button')).find(b => b.textContent?.includes(label));
  if (!found) throw new Error(`Missing button: ${label}`);
  return found;
}

it('keeps permission decisions pending until confirmed and allows retry after failure', async () => {
  const events: ChatEvent[] = [user, {kind: 'request', id: 'a', title: 'Cấp quyền', detail: 'Đọc tệp'}];
  const onAnswer = vi.fn().mockRejectedValueOnce(new Error('Mất kết nối')).mockResolvedValue(undefined);
  show(events, {onAnswer});
  expect(log.textContent).toContain('Đọc tệp');
  await act(async () => button('Cho phép').click());
  expect(onAnswer).toHaveBeenCalledWith('a', {allow: true});
  expect(log.querySelector('[role="alert"]')?.textContent).toContain('Mất kết nối');
  await act(async () => button('Từ chối').click());
  expect(onAnswer).toHaveBeenLastCalledWith('a', {allow: false});
  expect(button('Cho phép').disabled).toBe(true);
  expect(log.textContent).not.toContain('Đã từ chối');
  show([...events, {kind: 'resolved', id: 'a', answer: {allow: false}}]);
  expect(log.textContent).toContain('Đã từ chối');
  expect(log.textContent).not.toContain('Cho phép');
  show([...events, {kind: 'error', message: 'Đã dừng'}, user]);
  expect(log.textContent).not.toContain('Cho phép');
});

it('collects single, multiple and free answers together and shows the confirmed reply on reload', async () => {
  const request: ChatEvent = {kind: 'request', id: 'q', title: 'Thiết lập', questions: [
    {id: 'size', text: 'Khung hình', options: ['Dọc', 'Ngang']},
    {id: 'tracks', text: 'Âm thanh', multiple: true, options: ['Nhạc', 'Giọng đọc']},
    {id: 'title', text: 'Tiêu đề'},
  ]};
  const onAnswer = vi.fn().mockResolvedValue(undefined);
  show([request], {onAnswer});
  const inputs = log.querySelectorAll<HTMLInputElement>('input');
  expect(log.querySelectorAll('input[type=radio]')).toHaveLength(2);
  expect(log.querySelectorAll('input[type=checkbox]')).toHaveLength(2);
  for (const input of inputs) act(() => input.click());
  expect(button('Gửi câu trả lời').disabled).toBe(true);
  const field = log.querySelector<HTMLTextAreaElement>('textarea[name="2"]')!;
  act(() => {
    field.setRangeText('  Mùa hè  ');
    field.dispatchEvent(new Event('input', {bubbles: true}));
  });
  await act(async () => button('Gửi câu trả lời').click());
  const answer = {answers: {size: ['Ngang'], tracks: ['Nhạc', 'Giọng đọc'], title: ['Mùa hè']}};
  expect(onAnswer).toHaveBeenCalledWith('q', answer);
  show([request, {kind: 'resolved', id: 'q', answer}], {chatId: 'b'});
  expect(log.querySelector('textarea')).toBeNull();
  expect(log.textContent).toContain('Mùa hè');
  expect(log.textContent).toContain('Nhạc, Giọng đọc');
});

it('copies only user text, even when a media preview includes its filename', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('navigator', {clipboard: {writeText}});
  show([user], {media: name => <a href={name}>{name}</a>});
  await act(async () => log.querySelector<HTMLButtonElement>('[aria-label="Sao chép"]')!.click());
  expect(writeText).toHaveBeenCalledWith('Xem ảnh');
});

it('keeps both turns readable when the provider reuses tool IDs and a timestamp is invalid', () => {
  show([{...user, at: NaN}, {kind: 'tool', name: 'Bash', id: '1', summary: 'ls projects', status: 'done', output: 'Bản cũ'},
    {kind: 'done', durationMs: null, costUsd: null}, user, {kind: 'tool', name: 'Bash', id: '1', summary: 'ls', status: 'running'}],
    {verbose: true, output: {'1': 'Bản mới'}});
  expect([...log.querySelectorAll('pre')].map(el => el.textContent)).toEqual(['Bản cũ', 'Bản mới']);
  expect(log.querySelectorAll('time')).toHaveLength(1);
});

it('hides routine tools by default, keeps full long replies and preserves the original fork index', () => {
  const reply = 'Câu trả lời dài. '.repeat(95) + 'Phần cuối cùng.';
  const onFork = vi.fn();
  show([user, {kind:'tool',id:'a',name:'Read',summary:'secret.md',status:'done'},
    {kind:'tool',id:'b',name:'Bash',summary:'ls projects',status:'running'},
    {kind:'text',text:reply}], {jump:vi.fn(),onFork});
  expect(log.textContent).not.toMatch(/secret.md|ls projects|thao tác|Xem đầy đủ|Thu gọn/);
  expect(log.textContent).toContain('Phần cuối cùng.');
  expect(log.querySelector('details')).toBeNull();
  log.querySelectorAll<HTMLButtonElement>('[aria-label="Tách nhánh từ đây"]')[1].click();
  expect(onFork).toHaveBeenCalledWith(3);
});
