import {useState} from 'react';
import {RotateCw, SwatchBook} from 'lucide-react';
import {useChatBusy} from '../../api/chat.ts';
import {useSceneTemplates, useSetVideoStyle} from '../../api/hooks.ts';
import {useScript} from '../../api/script.ts';
import {Button, Popover} from '../../ui/index.ts';
import {StyleChoices} from '../Projects/StyleChoices.tsx';
import {useEditor} from './EditorContext.tsx';
import {usesVideoStyle} from './sceneTemplateUse.ts';
import s from './SceneTemplates.module.css';

/** "Phong cách" next to the preview: the video styles as moving previews. A choice is written as its own point in the
 *  project history; the Editor then adopts the new storyboard as one undo step and rebuilds the preview. */
export function StyleControl({className}: {className?: string}): React.JSX.Element | null {
  const {slug, storyboard, save} = useEditor();
  const shown = usesVideoStyle(storyboard);
  const library = useSceneTemplates(shown);
  const kind = useScript(slug).data?.script?.kind;
  const chatBusy = !!useChatBusy(slug);
  const change = useSetVideoStyle(slug);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const styles = library.data?.styles ?? [];
  if (!styles.length || !shown) return null;
  // a video without a style of its own is drawn in the studio's default; with a single style that can only be this one
  const current = storyboard.videoStyle ?? (styles.length === 1 ? styles[0].id : null);
  const title = styles.find((st) => st.id === current)?.title;
  const locked = chatBusy || save.dirty || save.state === 'saving' || change.isPending;
  const choose = (id: string) => {
    if (id === current || locked) return;
    setFailed(null);
    // tool and network text stays out of the screen: one fixed line with a retry
    void save.flush().then(() => change.mutateAsync(id)).then(() => setOpen(false), () => setFailed(id));
  };
  return (
    <Popover align="end" open={open} onOpenChange={setOpen} trigger={
      <Button size="sm" className={className} icon={<SwatchBook size={16} aria-hidden />} aria-label={`Phong cách video${title ? `: ${title}` : ''}`}>
        <span>Phong cách{title && <span className={s.styleName}>: {title}</span>}</span>
      </Button>}>
      <div className={s.styles}>
        <b>Phong cách video</b>
        <StyleChoices label="Phong cách video" styles={styles} templates={library.data?.templates ?? []} kind={kind} value={(change.isPending ? change.variables : current) ?? null}
          disabled={locked} onChange={(st) => { if (st) choose(st.id); }} />
        {failed && (
          <div className={s.failed} role="alert">
            <span>Chưa đổi được phong cách. Hãy thử lại.</span>
            <Button size="sm" icon={<RotateCw size={15} aria-hidden />} onClick={() => choose(failed)}>Thử lại</Button>
          </div>
        )}
        <p role="status">{change.isPending ? 'Đang đổi phong cách…'
          : chatBusy ? 'Chờ trợ lý làm xong rồi đổi phong cách.'
          : save.dirty || save.state === 'saving' ? 'Chờ lưu xong thay đổi hiện tại rồi đổi phong cách.'
          : styles.length === 1 ? 'Hiện mới có một phong cách. Khi có thêm, bạn đổi ở đây.'
          : 'Chọn một phong cách để dựng lại bản xem trước. Bấm Hoàn tác nếu muốn quay lại.'}</p>
      </div>
    </Popover>
  );
}
