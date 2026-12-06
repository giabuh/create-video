import React from 'react';
import {useFontsLoaded} from '../../fit';
import {fontFamily} from '../../fonts';
import {Content, FitText, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {lines, longText, text, z, type MotionProps} from '../../motion/schema';
import {Bubble, Dots, Pop, Stage, Tag} from './parts';
import {C, clamp01} from './style';

export const AiDraftSchema = z.object({
  ask: text('Tin nhắn của bạn gửi cho AI'),
  draft: longText('Bản nháp AI viết'),
  edits: lines('Chỗ bạn sửa: "chữ cũ|chữ mới" (chữ cũ phải nằm trong bản nháp)'),
  note: text('Nhãn nhỏ dưới bong bóng khi sửa'),
  label: text('Nhãn minh họa'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof AiDraftSchema>;

type Seg = {text: string; to?: string};

const split = (draft: string, edits: string[]): Seg[] => {
  let segs: Seg[] = [{text: draft}];
  for (const e of edits) {
    const [from, to = ''] = e.split('|');
    segs = segs.flatMap((s) => {
      if (s.to !== undefined) return [s];
      const k = s.text.indexOf(from);
      if (k < 0 || !from) return [s];
      return [{text: s.text.slice(0, k)}, {text: from, to}, {text: s.text.slice(k + from.length)}];
    });
  }
  return segs.filter((s) => s.text);
};

/** You ask, the AI chat types a draft, then you swap a few words (highlighted). Times: ask, AI typing, draft start, edit. */
export const AiDraft: React.FC<Props> = ({ask, draft, edits, note, label, itemTimes}) => {
  const t = useSeconds();
  const cw = useKit().content.w;
  const loaded = useFontsLoaded();
  if (!loaded) return null;
  const tAsk = itemTime(itemTimes, 0, 0.2);
  const tAi = itemTime(itemTimes, 1, 1.2);
  const tDraft = itemTime(itemTimes, 2, 2.4);
  const tEdit = itemTime(itemTimes, 3, 4.4);
  const typeDur = Math.max(0.6, tEdit - tDraft - 0.15);
  const shown = Math.floor(clamp01((t - tDraft) / typeDur) * draft.length);
  const edited = t >= tEdit;
  let used = 0;

  return (
    <Stage>
      <Content>
        <div style={{position: 'absolute', left: 0, top: 6}}>
          <Tag text={label} />
        </div>
        <Bubble side="out" at={tAsk} left={140} top={100} w={cw - 140} h={170} style={{padding: '14px 36px'}}>
          <FitText text={ask} width={cw - 140 - 72} height={142} max={54} weight={800} style={{display: 'flex', alignItems: 'center', color: C.ink}} />
        </Bubble>
        <Dots side="ai" from={tAi} until={tDraft} pos={{left: 90, top: 330}} />
        <div style={{position: 'absolute', left: 0, top: 330, width: 84, height: 84, borderRadius: 42, background: C.royal, color: C.white, fontFamily, fontWeight: 800, fontSize: 38, lineHeight: '84px', textAlign: 'center', opacity: t >= tAi ? 1 : 0}}>AI</div>
        {t >= tDraft && (
          <Pop at={tDraft} side="in" style={{left: 90, top: 330, width: cw - 90}}>
            <div style={{background: C.mist, color: C.ink, borderRadius: '46px 46px 46px 10px', boxShadow: '0 14px 30px rgba(0,0,0,.28)', padding: '36px 40px 40px', fontFamily, fontWeight: 700, fontSize: 52, lineHeight: 1.4}}>
              {split(draft, edits).map((s, i) => {
                const from = used;
                used += s.text.length;
                if (s.to !== undefined) {
                  if (edited) return <mark key={i} style={{background: C.sun, color: C.ink, borderRadius: 10, padding: '0 8px', fontWeight: 800}}>{s.to}</mark>;
                  return <span key={i}>{s.text.slice(0, Math.max(0, shown - from))}</span>;
                }
                return <span key={i}>{s.text.slice(0, Math.max(0, shown - from))}</span>;
              })}
            </div>
          </Pop>
        )}
        <Pop at={tEdit} side="out" style={{right: 0, top: 920}}>
          <Tag text={note} style={{background: C.sun, color: C.ink, fontSize: 40, padding: '10px 28px'}} />
        </Pop>
      </Content>
    </Stage>
  );
};


