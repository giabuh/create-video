import React from 'react';
import {useFontsLoaded} from '../../fit';
import {fontFamily} from '../../fonts';
import {Content, FitText, enterAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {lines, text, z, type MotionProps} from '../../motion/schema';
import {Pop, Stage, Tag} from './parts';
import {C, K} from './style';

export const BeforeAfterSchema = z.object({
  title: text('Tiêu đề trên cùng'),
  label: text('Nhãn minh họa'),
  beforeTag: text('Nhãn bài trước'),
  afterTag: text('Nhãn bài sau'),
  before: lines('Các dòng của bài trước (dòng đầu là tên món)'),
  after: lines('Các dòng của bài sau (dòng đầu là tên món)'),
  circle: z.number().int().default(1).meta({title: 'Dòng của bài sau được khoanh (đếm từ 0)'}),
  ...itemsAtShape,
});

type Props = MotionProps<typeof BeforeAfterSchema>;

const CARD_H = 420;

const Cake: React.FC = () => (
  <svg viewBox="0 0 200 200" width="100%" height="100%">
    <rect width="200" height="200" rx="22" fill="#FFE9B8" />
    <ellipse cx="100" cy="158" rx="78" ry="16" fill="#E7C98D" />
    <rect x="42" y="98" width="116" height="58" rx="14" fill="#F5B86B" />
    <rect x="52" y="72" width="96" height="36" rx="12" fill="#FFF3DC" />
    <circle cx="100" cy="62" r="11" fill="#E5484D" />
  </svg>
);

const Post: React.FC<{tag: string; label: string; rows: string[]; at: number; top: number; w: number; circleRow?: number; circleAt: number}> = ({tag, label, rows, at, top, w, circleRow, circleAt}) => {
  const t = useSeconds();
  const [name, ...rest] = rows;
  const c = enterAt(t, circleAt, K, 0.6);
  return (
    <Pop at={at} side="in" style={{left: 0, top, width: w, height: CARD_H}}>
      <div style={{position: 'relative', width: '100%', height: '100%', background: C.white, borderRadius: 40, boxShadow: '0 14px 30px rgba(0,0,0,.28)', padding: 28, boxSizing: 'border-box'}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 18, height: 60}}>
          <div style={{width: 54, height: 54, borderRadius: 27, background: C.royal}} />
          <div style={{width: 220, height: 20, borderRadius: 10, background: C.mist}} />
          <div style={{flex: 1}} />
          <Tag text={tag} style={{background: C.royal, fontSize: 32}} />
        </div>
        <div style={{display: 'flex', gap: 26, marginTop: 20}}>
          <div style={{width: 250, height: 250, flex: 'none'}}>
            <Cake />
          </div>
          <div style={{flex: 1, minWidth: 0}}>
            <div style={{fontFamily, fontWeight: 800, fontSize: 46, lineHeight: '64px', color: C.ink, whiteSpace: 'nowrap'}}>{name}</div>
            {rest.map((r, i) => (
              <div key={i} style={{fontFamily, fontWeight: 700, fontSize: 36, lineHeight: '60px', color: C.ink, whiteSpace: 'nowrap', marginTop: i === 0 ? 10 : 0}}>
                <span style={{position: 'relative', display: 'inline-block'}}>
                  {r}
                  {i + 1 === circleRow && (
                    <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{position: 'absolute', left: -16, top: -6, width: 'calc(100% + 32px)', height: 'calc(100% + 12px)', overflow: 'visible', pointerEvents: 'none'}}>
                      <ellipse cx="50" cy="50" rx="49" ry="46" fill="none" stroke={C.sun} strokeWidth={8} strokeLinecap="round" vectorEffect="non-scaling-stroke" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - c} />
                    </svg>
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
        <div style={{position: 'absolute', right: 26, bottom: 18}}>
          <Tag text={label} style={{fontSize: 30, background: 'rgba(11,21,48,.8)'}} />
        </div>
      </div>
    </Pop>
  );
};

/** Same product, two illustrative posts (before: only a price slot; after: the reason to buy). Never shows a price or result. */
export const BeforeAfter: React.FC<Props> = ({title, label, beforeTag, afterTag, before, after, circle, itemTimes}) => {
  const {content} = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;
  const tB = itemTime(itemTimes, 0, 0.8);
  const tA = itemTime(itemTimes, 1, 2.6);
  const tC = itemTime(itemTimes, 2, 4.4);

  return (
    <Stage>
      <Content>
        <div style={{position: 'absolute', left: 0, top: 24}}>
          <FitText text={title} width={content.w} height={100} max={76} weight={800} wrap={false} style={{color: C.white, textAlign: 'center'}} />
        </div>
        <Post tag={beforeTag} label={label} rows={before} at={tB} top={170} w={content.w} circleAt={9999} />
        <Post tag={afterTag} label={label} rows={after} at={tA} top={170 + CARD_H + 50} w={content.w} circleRow={circle} circleAt={tC} />
      </Content>
    </Stage>
  );
};
