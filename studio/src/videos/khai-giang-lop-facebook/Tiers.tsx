import React from 'react';
import {useFontsLoaded} from '../../fit';
import {Content, FitText, itemTime, itemsAtShape, useKit} from '../../kit';
import {lines, z, type MotionProps} from '../../motion/schema';
import {Pop, Stage} from './parts';
import {C} from './style';

export const TiersSchema = z.object({
  tiers: lines('Các tầng, từ ngoài vào trong: "Tên|Mô tả"'),
  ...itemsAtShape,
});

type Props = MotionProps<typeof TiersSchema>;

const FILL = [C.royal, C.white, C.sun];
const TEXT = [C.white, C.ink, C.ink];
const HEAD = 176;
const INSET = 34;

/** Nested bubbles: each tier sits inside the previous one and pops on its spoken word; the last one holds a tiny post. */
export const Tiers: React.FC<Props> = ({tiers, itemTimes}) => {
  const {content} = useKit();
  const loaded = useFontsLoaded();
  if (!loaded) return null;
  const n = tiers.length;
  const H = Math.min(content.h - 20, n * (HEAD + 24) + 340);
  const top0 = (content.h - H) / 2;

  const rect = (k: number) => ({left: k * INSET, top: top0 + k * (HEAD + 24), w: content.w - 2 * k * INSET, h: H - k * (HEAD + 24) - k * INSET});

  return (
    <Stage>
      <Content>
        {tiers.map((row, k) => {
          const [name, desc = ''] = row.split('|');
          const r = rect(k);
          const at = itemTime(itemTimes, k, 0.2 + k * 0.9);
          const last = k === n - 1;
          return (
            <Pop key={k} at={at} side="in" style={{left: r.left, top: r.top, width: r.w, height: r.h}}>
              <div style={{width: '100%', height: '100%', background: FILL[k % 3], borderRadius: 46, boxShadow: '0 14px 30px rgba(0,0,0,.28)', position: 'relative'}}>
                <div style={{position: 'absolute', left: 34, top: 20, width: 84, height: 84, borderRadius: 42, background: TEXT[k % 3], color: FILL[k % 3], fontFamily: 'Barlow Condensed', fontWeight: 900, fontSize: 64, lineHeight: '84px', textAlign: 'center'}}>{k + 1}</div>
                <div style={{position: 'absolute', left: 138, top: 10, color: TEXT[k % 3]}}>
                  <FitText text={name} width={r.w - 138 - 24} height={92} max={72} weight={800} wrap={false} style={{color: TEXT[k % 3]}} />
                  <FitText text={desc} width={r.w - 138 - 24} height={58} max={42} weight={700} wrap={false} style={{color: TEXT[k % 3], opacity: 0.85}} />
                </div>
                {last && (
                  <div style={{position: 'absolute', left: 34, right: 34, top: HEAD, bottom: 30, borderRadius: 28, background: C.white, padding: 26, boxSizing: 'border-box'}}>
                    <div style={{display: 'flex', gap: 22, height: '100%'}}>
                      <div style={{width: '42%', borderRadius: 18, background: `linear-gradient(135deg, ${C.mist}, #8FB0FF)`}} />
                      <div style={{flex: 1, display: 'flex', flexDirection: 'column', gap: 16, paddingTop: 6}}>
                        {[100, 82, 90, 60].map((w, i) => (
                          <div key={i} style={{height: 22, width: `${w}%`, borderRadius: 11, background: i === 0 ? C.ink : C.mist}} />
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </Pop>
          );
        })}
      </Content>
    </Stage>
  );
};
