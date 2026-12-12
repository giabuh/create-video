// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {expect, it, vi} from 'vitest';
import {ChatMedia, PendingMedia} from './ChatMedia.tsx';

it('opens uploaded files in new tabs, keeps image previews and lets the user remove a draft', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div');
  const root = createRoot(host);
  const remove = vi.fn();
  try {
    await act(async () => root.render(<>
      {['a.jpg', 'b.mp4', 'c.wav', 'd.pdf'].map(name => <ChatMedia key={name} chatId="test" name={name} />)}
      <PendingMedia file={new File(['%PDF-'], 'Tài liệu.pdf')} remove={remove} />
    </>));
    expect([...host.querySelectorAll('a[target="_blank"]')].map(a => a.getAttribute('href'))).toEqual([
      '/api/chats/test/images/a.jpg', '/api/chats/test/media/b.mp4', '/api/chats/test/media/c.wav', '/api/chats/test/media/d.pdf',
    ]);
    expect(host.querySelector('img')?.alt).toBe('Ảnh đính kèm');
    expect(host.textContent).toContain('Tài liệu.pdf');
    await act(async () => host.querySelector('button')!.click());
    expect(remove).toHaveBeenCalledOnce();
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
