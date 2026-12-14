import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import {useFontsLoaded, widthOf} from '../../fit';
import {fontFamily} from '../../fonts';
import {auditRole, enterAt, exitAt, itemTime, itemsAtShape, useKit, useSeconds} from '../../kit';
import {lines, text, z, type MotionProps} from '../../motion/schema';
import {
  Badge,
  Blueprint,
  Box,
  IconPair,
  IconPhone,
  IconSpark,
  Line,
  Mark,
  PinChip,
  Ring,
  Row,
  Shade,
  Tag,
  scribble,
  underline,
} from './parts';
import {C, K, posterFit, posterWidth, ringPose} from './style';

/* Every scene: poster type straight on bright footage (Shot layers underneath), one yellow marker gesture per idea,
   reveals on the voice through itemsAt. Word lists in props are split on spaces; itemsAt holds one voice word per
   displayed word, in order, followed by the scene's extra cue words (documented per scene). */

type Times = number[] | undefined;
const words = (l: string) => l.split(/\s+/).filter(Boolean);
/** Per-line word times taken in order from itemTimes starting at `from`; returns [times per line, next index]. */
const lineTimes = (times: Times, ls: string[], from = 0, fb = 0.1): [number[][], number] => {
  let k = from;
  const out = ls.map((l) => words(l).map(() => itemTime(times, k, fb + 0.12 * k++)));
  return [out, k];
};
const chipW = (label: string) => Math.ceil(widthOf(label, 42, 800, fontFamily) + 100);

/* ---------------- hook: centre stack, ring on the last line ---------------- */
export const HookSchema = z.object({lines: lines('Dòng chữ (dòng cuối được khoanh)'), ...itemsAtShape});
export const Hook: React.FC<MotionProps<typeof HookSchema>> = ({lines: ls, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  if (!useFontsLoaded()) return null;
  const cx = content.x + content.w / 2;
  const [at] = lineTimes(itemTimes, ls);
  const last = ls.length - 1;
  const ys = [700, 885, 1105];
  const sizes = ls.map((l, i) => posterFit(l, content.w - (i === last ? 160 : 80), i === last ? 210 : 150));
  const lastAt = Math.max(...at[last]);
  const ring = ringPose(cx, ys[last], posterWidth(ls[last], sizes[last]), sizes[last], -2);
  return (
    <AbsoluteFill>
      <Shade side="bottom" height={1250} strength={0.45} dots />
      {ls.map((l, i) => (
        <Row key={i} words={words(l)} at={at[i]} t={t} size={sizes[i]} cy={ys[i] ?? 700 + i * 190} />
      ))}
      <Ring pose={ring} draw={enterAt(t, lastAt + 0.12, K, 0.4)} />
    </AbsoluteFill>
  );
};

/* ---------------- myth: top-left staircase with marker arrows, scribbled out ---------------- */
/** itemsAt: [tag word, ...one per step word, strike word (+0.3 s)]. */
export const MythSchema = z.object({label: text('Nhãn'), steps: lines('Các bước'), ...itemsAtShape});
export const Myth: React.FC<MotionProps<typeof MythSchema>> = ({label, steps, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  if (!useFontsLoaded()) return null;
  const L = content.x + 6;
  const tagAt = itemTime(itemTimes, 0, 0.4);
  const [at, k] = lineTimes(itemTimes, steps, 1, 1.5);
  const strikeAt = itemTime(itemTimes, k, 3.09) + 0.3;
  const indent = [0, 120, 240];
  const ys = [440, 640, 870];
  const sizes = steps.map((s, i) => posterFit(s, content.w - indent[i] - 20, i === steps.length - 1 ? 200 : 140));
  const last = steps.length - 1;
  const lastW = posterWidth(steps[last], sizes[last]);
  const lx = L + indent[last];
  return (
    <AbsoluteFill>
      <Shade side="top" height={1150} strength={0.6} dots />
      <Tag label={label} x={L} y={content.y + 30} t={t} at={tagAt} />
      {steps.map((s, i) => (
        <Row key={i} words={words(s)} at={at[i]} t={t} size={sizes[i]} cy={ys[i]} x={L + indent[i]} w={content.w - indent[i]} align="left" />
      ))}
      {[0, 1].map((i) => {
        const x0 = L + indent[i] + 40;
        const y0 = ys[i] + sizes[i] * 0.5;
        const x1 = L + indent[i + 1] - 22;
        const y1 = ys[i + 1];
        const go = Math.max(...at[i]) + 0.05;
        return (
          <React.Fragment key={i}>
            <Mark d={`M${x0} ${y0} Q ${x0} ${y1} ${x1} ${y1}`} draw={enterAt(t, go, K, 0.3)} width={12} />
            <Mark d={`M${x1 - 24} ${y1 - 20} L${x1} ${y1} L${x1 - 24} ${y1 + 20}`} draw={enterAt(t, go + 0.28, K, 0.12)} width={12} />
          </React.Fragment>
        );
      })}
      <Mark d={scribble(lx - 16, lx + lastW + 16, ys[last] - sizes[last] * 0.02, sizes[last] * 0.5)} draw={enterAt(t, strikeAt, K, 0.4)} width={16} />
    </AbsoluteFill>
  );
};

/* ---------------- truth: AI badge on footage, then a blueprint sheet with three big questions ---------------- */
/** itemsAt: [sheet word, ...one per question word, ...one per verdict word]. */
export const TruthSchema = z.object({questions: lines('Ba câu hỏi'), verdict: text('Kết luận (được khoanh)'), ...itemsAtShape});
export const Truth: React.FC<MotionProps<typeof TruthSchema>> = ({questions, verdict, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  if (!useFontsLoaded()) return null;
  const cx = content.x + content.w / 2;
  const sheetAt = itemTime(itemTimes, 0, 1.48);
  const [qAt, k] = lineTimes(itemTimes, questions, 1, 1.7);
  const [[vAt]] = lineTimes(itemTimes, [verdict], k, 4.1);
  const rise = enterAt(t, sheetAt - 0.12, K, 0.38);
  const box = 100;
  const tx = content.x + box + 50;
  const qSize = Math.min(...questions.map((q) => posterFit(q, content.w - box - 60, 150)));
  const ys = [440, 640, 840];
  const vSize = posterFit(verdict, content.w - 180, 210);
  const vy = 1100;
  const spin = Math.sin(t * 2.2) * 8;
  return (
    <AbsoluteFill>
      {t < sheetAt + 0.3 && (
        <>
          <Shade side="top" height={800} strength={0.45} />
          <Badge cx={cx + 170} cy={470} r={112} t={t} at={0.08} spin={spin}>
            <IconSpark size={170} />
          </Badge>
          <Ring pose={{cx: cx + 170, cy: 470, rx: 156, ry: 156, rot: 0}} draw={enterAt(t, 0.3, K, 0.45)} />
        </>
      )}
      {rise > 0 && (
        <AbsoluteFill style={{transform: `translateY(${(1 - rise) * 1920}px) rotate(${(1 - rise) * -2}deg)`}}>
          <Blueprint />
          {questions.map((q, i) => (
            <React.Fragment key={i}>
              <Box x={content.x + 14} cy={ys[i]} size={box} t={t} at={qAt[i][0] - 0.05} />
              <Row words={words(q)} at={qAt[i]} t={t} size={qSize} cy={ys[i]} x={tx} w={content.w - box - 50} align="left" />
            </React.Fragment>
          ))}
          <Row words={words(verdict)} at={vAt} t={t} size={vSize} cy={vy} />
          <Ring pose={ringPose(cx, vy, posterWidth(verdict, vSize), vSize, -2)} draw={enterAt(t, Math.max(...vAt) + 0.1, K, 0.4)} />
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

/* ---------------- stakes: small checklist top-left, poster line at the bottom ---------------- */
/** itemsAt: [checklist word, ...one per title word]; the last two title words get the marker underline. */
export const StakesSchema = z.object({fields: lines('Ba câu hỏi'), title: lines('Dòng chính (2 dòng)'), ...itemsAtShape});
export const Stakes: React.FC<MotionProps<typeof StakesSchema>> = ({fields, title, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  if (!useFontsLoaded()) return null;
  const cx = content.x + content.w / 2;
  const listAt = itemTime(itemTimes, 0, 0.05);
  const [at] = lineTimes(itemTimes, title, 1, 0.1);
  const fs = 64;
  const size = Math.min(...title.map((l) => posterFit(l, content.w - 40, 150)));
  const ys = [960, 1145];
  const last = title[title.length - 1];
  const lw = posterWidth(last, size);
  const tail = words(last).slice(-2).join(' ');
  const x1 = cx + lw / 2;
  const x0 = x1 - posterWidth(tail, size);
  const lastAt = Math.max(...at[at.length - 1]);
  return (
    <AbsoluteFill>
      <Shade side="top" height={700} strength={0.5} />
      <Shade side="bottom" height={1050} strength={0.65} dots />
      {fields.map((f, i) => {
        const y = content.y + 92 + i * 92;
        const a = listAt + i * K.stagger;
        return (
          <React.Fragment key={i}>
            <Box x={content.x + 12} cy={y} size={54} t={t} at={a} />
            <Row words={[f]} at={[a]} t={t} size={fs} cy={y} x={content.x + 92} w={content.w - 92} align="left" />
          </React.Fragment>
        );
      })}
      {title.map((l, i) => (
        <Row key={i} words={words(l)} at={at[i]} t={t} size={size} cy={ys[i]} />
      ))}
      <Mark d={underline(x0, x1, ys[1] + size * 0.5)} draw={enterAt(t, lastAt + 0.15, K, 0.35)} width={14} />
    </AbsoluteFill>
  );
};

/* ---------------- help: course title top (ring on the last word), then three answers ticked on the voice ---------------- */
/** itemsAt: [...one per course word, checklist word, ...one tick word per answer]. */
export const HelpSchema = z.object({course: lines('Tên khóa (3 dòng, từ cuối được khoanh)'), answers: lines('Ba việc bạn tự làm'), ...itemsAtShape});
export const Help: React.FC<MotionProps<typeof HelpSchema>> = ({course, answers, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  if (!useFontsLoaded()) return null;
  const cx = content.x + content.w / 2;
  const [at, k] = lineTimes(itemTimes, course, 0, 0.4);
  const listAt = itemTime(itemTimes, k, 4.12);
  const ticks = answers.map((_, i) => itemTime(itemTimes, k + 1 + i, 4.7 + i * 0.8));
  const ys = [330, 505, 750];
  const sizes = course.map((l, i) => posterFit(l, content.w - 40, i === 2 ? 230 : 140));
  const lastLine = course[course.length - 1];
  const lastWord = words(lastLine).slice(-1)[0];
  const ls = sizes[sizes.length - 1];
  const lineW = posterWidth(lastLine, ls);
  const kwW = posterWidth(lastWord, ls);
  const kwCx = cx + lineW / 2 - kwW / 2;
  const ringAt = Math.max(...at[at.length - 1]) + 0.1;
  const box = 96;
  const aSize = Math.min(...answers.map((a) => posterFit(a, content.w - box - 70, 140)));
  const ay = [540, 730, 920];
  return (
    <AbsoluteFill>
      <Shade side="top" height={1050} strength={0.55} dots />
      {course.map((l, i) => (
        <Row key={i} words={words(l)} at={at[i]} t={t} size={sizes[i]} cy={ys[i]} exitEnd={listAt} />
      ))}
      <Ring pose={ringPose(kwCx, ys[2], kwW, ls, -4, 56)} draw={enterAt(t, ringAt, K, 0.4)} opacity={exitAt(t, listAt, K)} />
      {answers.map((a, i) => {
        const on = t >= ticks[i];
        return (
          <React.Fragment key={i}>
            <Box x={content.x + 14} cy={ay[i]} size={box} t={t} at={listAt + i * K.stagger} tickAt={ticks[i]} />
            <Row
              words={[a]}
              at={[listAt + i * K.stagger]}
              t={t}
              size={aSize}
              cy={ay[i]}
              x={content.x + box + 60}
              w={content.w - box - 60}
              align="left"
              color={on ? C.marker : C.chalk}
            />
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};

/* ---------------- practice: top poster (clear of the 1-1 pair's faces), 1-1 badge bottom-right, then "học từ đầu" ---------------- */
/** itemsAt: [...one per title word, badge word, badge label word, second line word, underline word]. */
export const PracticeSchema = z.object({title: lines('Dòng chính (3 dòng, dòng cuối gạch chân)'), badge: text('Nhãn huy hiệu'), line2: text('Dòng sau'), ...itemsAtShape});
export const Practice: React.FC<MotionProps<typeof PracticeSchema>> = ({title, badge, line2, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  if (!useFontsLoaded()) return null;
  const cx = content.x + content.w / 2;
  const [at, k] = lineTimes(itemTimes, title, 0, 0.05);
  const badgeAt = itemTime(itemTimes, k, 2.34);
  const labelAt = itemTime(itemTimes, k + 1, 2.6);
  const l2At = itemTime(itemTimes, k + 2, 3.38);
  const ulAt = itemTime(itemTimes, k + 3, 5.07);
  const size = Math.min(...title.map((l) => posterFit(l, content.w - 40, 124)));
  const ys = [290, 440, 590];
  const last = title[title.length - 1];
  const lw = posterWidth(last, size);
  const titleEnd = Math.max(...at[at.length - 1]);
  const bw = 400;
  const bx = content.x + content.w - bw;
  const bcx = bx + bw / 2;
  const l2Size = posterFit(line2, content.w - 60, 200);
  const l2y = 400;
  const l2W = posterWidth(line2, l2Size);
  const tail = words(line2).slice(-2).join(' ');
  const ux1 = cx + l2W / 2;
  const ux0 = ux1 - posterWidth(tail, l2Size);
  return (
    <AbsoluteFill>
      <Shade side="top" height={1000} strength={0.6} dots />
      <Shade side="bottom" height={800} strength={0.45} />
      {title.map((l, i) => (
        <Row key={i} words={words(l)} at={at[i]} t={t} size={size} cy={ys[i]} exitEnd={l2At} />
      ))}
      <Mark d={underline(cx - lw / 2, cx + lw / 2, ys[2] + size * 0.5)} draw={enterAt(t, titleEnd + 0.15, K, 0.35)} opacity={exitAt(t, l2At, K)} width={14} />
      <Badge cx={bcx} cy={930} r={106} t={t} at={badgeAt}>
        <IconPair size={166} />
      </Badge>
      <Ring pose={{cx: bcx, cy: 930, rx: 148, ry: 148, rot: 0}} draw={enterAt(t, badgeAt + 0.2, K, 0.45)} />
      <Row words={words(badge)} at={words(badge).map((_, i) => labelAt + i * 0.1)} t={t} size={104} cy={1170} x={bx} w={bw} />
      <Row words={words(line2)} at={words(line2).map((_, i) => l2At + i * K.stagger)} t={t} size={l2Size} cy={l2y} />
      <Mark d={underline(ux0, ux1, l2y + l2Size * 0.5)} draw={enterAt(t, ulAt, K, 0.35)} width={16} />
    </AbsoluteFill>
  );
};

/* ---------------- opening: huge month ringed, subline, two pin chips ---------------- */
/** itemsAt: [...one per month word, subline word, ...one per place]. */
export const OpeningSchema = z.object({month: text('Tháng (được khoanh)'), sub: text('Dòng nhỏ'), places: lines('Nơi khai giảng'), ...itemsAtShape});
export const Opening: React.FC<MotionProps<typeof OpeningSchema>> = ({month, sub, places, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  if (!useFontsLoaded()) return null;
  const cx = content.x + content.w / 2;
  const [[mAt], k] = lineTimes(itemTimes, [month], 0, 0.15);
  const subAt = itemTime(itemTimes, k, 0.77);
  const pAt = places.map((_, i) => itemTime(itemTimes, k + 1 + i, 1.8 + i * 0.5));
  const size = posterFit(month, content.w - 160, 270);
  const my = 560;
  const ws = places.map(chipW);
  const gap = 28;
  let x = cx - (ws.reduce((a, b) => a + b, 0) + gap * (ws.length - 1)) / 2;
  return (
    <AbsoluteFill>
      <Shade side="top" height={1200} strength={0.55} dots />
      <Row words={words(month)} at={mAt} t={t} size={size} cy={my} />
      <Ring pose={ringPose(cx, my, posterWidth(month, size), size, -3, 56)} draw={enterAt(t, Math.max(...mAt) + 0.2, K, 0.45)} />
      <Line text={sub} t={t} at={subAt} cy={820} size={50} />
      {places.map((p, i) => {
        const el = <PinChip key={i} label={p} x={x} y={900} w={ws[i]} t={t} at={pAt[i]} rot={i % 2 ? 1.5 : -1.5} />;
        x += ws[i] + gap;
        return el;
      })}
    </AbsoluteFill>
  );
};

/* ---------------- offer: bottom-left stack, huge -35% ringed, "học phí" under it ---------------- */
/** itemsAt: [...one per small-line word, big word, ...one per sub word]. */
export const OfferSchema = z.object({lead: text('Dòng nhỏ'), big: text('Số lớn (được khoanh)'), sub: text('Dòng dưới'), ...itemsAtShape});
export const Offer: React.FC<MotionProps<typeof OfferSchema>> = ({lead, big, sub, itemTimes}) => {
  const t = useSeconds();
  const {content} = useKit();
  if (!useFontsLoaded()) return null;
  const [[leadAt], k] = lineTimes(itemTimes, [lead], 0, 0.05);
  const bigAt = itemTime(itemTimes, k, 1.81);
  const [[subAt]] = lineTimes(itemTimes, [sub], k + 1, 2.64);
  const L = content.x + 20;
  const W = content.w - 20;
  const leadSize = posterFit(lead, W - 20, 84);
  const bigSize = posterFit(big, W - 140, 300);
  const subSize = posterFit(sub, W - 20, 124);
  const by = 922;
  const bw = posterWidth(big, bigSize);
  return (
    <AbsoluteFill>
      <Shade side="bottom" height={1350} strength={0.6} dots />
      <Row words={words(lead)} at={leadAt} t={t} size={leadSize} cy={690} x={L} w={W} align="left" />
      <Row words={[big]} at={[bigAt]} t={t} size={bigSize} cy={by} x={L} w={W} align="left" />
      <Ring pose={{cx: L + bw / 2, cy: by - bigSize * 0.02, rx: bw / 2 + 56, ry: bigSize * 0.6, rot: -4}} draw={enterAt(t, bigAt + 0.25, K, 0.45)} width={18} />
      <Row words={words(sub)} at={subAt} t={t} size={subSize} cy={1188} x={L} w={W} align="left" color={C.marker} />
    </AbsoluteFill>
  );
};

/* ---------------- cta: ringing phone badge, huge number underlined, Zalo line, chips, logo plate ---------------- */
/** itemsAt: [badge word, line word, chips word, logo word]. */
export const CtaSchema = z.object({phone: text('Số điện thoại'), line: text('Dòng kêu gọi'), places: lines('Nơi khai giảng'), ...itemsAtShape});
export const Cta: React.FC<MotionProps<typeof CtaSchema>> = ({phone, line, places, itemTimes, brand}) => {
  const t = useSeconds();
  const {content} = useKit();
  if (!useFontsLoaded()) return null;
  const cx = content.x + content.w / 2;
  const t0 = itemTime(itemTimes, 0, 0.04);
  const lineAt = itemTime(itemTimes, 1, 0.3) + 0.25;
  const chipAt = itemTime(itemTimes, 2, 0.91);
  const logoAt = itemTime(itemTimes, 3, 1.41);
  const badge = {cx, cy: 380, r: 120};
  const parts = words(phone);
  const numSize = posterFit(phone, content.w - 60, 176);
  const nw = posterWidth(phone, numSize);
  const numCy = 645;
  const cycle = (t - 0.3) / 1.1;
  const ph = cycle - Math.floor(cycle);
  const shake = t > 0.3 && ph < 0.4 ? Math.sin(t * 60) * 9 * (1 - ph / 0.4) : 0;
  const ws = places.map(chipW);
  const gap = 24;
  let x = cx - (ws.reduce((a, b) => a + b, 0) + gap * (ws.length - 1)) / 2;
  const logoS = enterAt(t, logoAt, K, 0.35);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background: 'linear-gradient(to bottom, rgba(11,21,48,.62), rgba(11,21,48,.38) 70%, rgba(11,21,48,.5))'}} />
      {t > 0.3 &&
        [0, 0.5].map((o) => {
          const p = (ph + o) % 1;
          const rr = badge.r + 54 + p * 130;
          return (
            <div
              key={o}
              style={{
                position: 'absolute',
                left: badge.cx - rr,
                top: badge.cy - rr,
                width: rr * 2,
                height: rr * 2,
                borderRadius: '50%',
                border: `6px solid ${C.chalk}`,
                boxSizing: 'border-box',
                opacity: 0.6 * (1 - p),
              }}
            />
          );
        })}
      <Badge cx={badge.cx} cy={badge.cy} r={badge.r} t={t} at={t0} fill={C.ink} spin={shake}>
        <IconPhone size={136} />
      </Badge>
      <Ring pose={{cx: badge.cx, cy: badge.cy, rx: badge.r + 44, ry: badge.r + 44, rot: 0}} draw={enterAt(t, t0 + 0.1, K, 0.45)} />
      <Row words={parts} at={parts.map((_, i) => t0 + 0.15 + i * 0.1)} t={t} size={numSize} cy={numCy} role="cta" />
      <Mark d={underline(cx - nw / 2, cx + nw / 2, numCy + numSize * 0.62)} draw={enterAt(t, t0 + 0.7, K, 0.5)} width={13} />
      <Line text={line} t={t} at={lineAt} cy={800} size={48} color={C.marker} role="cta" />
      {places.map((p, i) => {
        const el = <PinChip key={i} label={p} x={x} y={872} w={ws[i]} t={t} at={chipAt + i * 0.12} rot={i % 2 ? 1.5 : -1.5} />;
        x += ws[i] + gap;
        return el;
      })}
      {logoS > 0 && brand.logo && (
        <div
          {...auditRole('logo')}
          style={{
            position: 'absolute',
            left: cx - 180,
            top: 1010,
            width: 360,
            height: 185,
            opacity: Math.min(1, logoS * 2),
            transform: `translateY(${(1 - logoS) * 32}px) rotate(1deg)`,
          }}
        >
          <Img src={staticFile("brands/demo/sao-viet-marketing.png")} style={{position: 'absolute', left: 0, top: 0, width: 360, height: 178, objectFit: 'contain'}} />
        </div>
      )}
    </AbsoluteFill>
  );
};
