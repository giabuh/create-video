import {useState} from 'react';
import {Combine, PenLine, Plus} from 'lucide-react';
import type {ScriptDirection} from '../../../shared/types.ts';
import {Button, Popover} from '../../ui/index.ts';
import {useFeedback} from './Feedback.tsx';
import chat from './direction0.svg';
import question from './direction1.svg';
import announce from './direction2.svg';
import s from './ScriptPane.module.css';

const graphics: Record<string, string> = {
  'pain-solution': 'chat',
  'lesson-learned': 'chat',
  viewpoint: 'chat',
  faq: 'question',
  'one-question': 'question',
  'myth-truth': 'question',
  mistakes: 'question',
  announce: 'announce',
  'who-for': 'announce',
  'proof-first': 'proof',
  'case-study': 'proof',
  'concept-example': 'proof',
  'curriculum-walk': 'steps',
  'tips-list': 'steps',
  steps: 'steps',
  'step-by-step': 'steps',
  chapters: 'steps',
  'class-day': 'book',
  'one-module': 'book',
  'quick-tip': 'book',
};

export function DirectionArt({framework}: {framework: string}) {
  const kind = Object.hasOwn(graphics, framework) ? graphics[framework] : 'custom';
  const src = kind === 'chat' ? chat : kind === 'announce' ? announce : kind === 'question' ? question : undefined;
  return (
    <div className={s.art} data-art={kind} aria-hidden>
      {src ? (
        <img src={src} alt="" />
      ) : (
        <svg viewBox="0 0 310 150" stroke="#29271f" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round">
          {kind === 'proof' ? (
            <g transform="rotate(-7 155 75)">
              <rect x="85" y="30" width="127" height="86" rx="12" fill="white" />
              <path d="M104 94V76h15v18zm25 0V63h15v31zm25 0V49h15v45z" fill="#89b9fd" />
              <circle cx="194" cy="97" r="29" fill="#89b9fd" />
              <path d="m181 96 9 10 18-20" strokeWidth={5} />
            </g>
          ) : kind === 'steps' ? (
            <g>
              <path d="M81 116V91h43V66h42V41h43v75z" fill="white" />
              <path d="m91 65 61-40m-23-3 23 3-5 21" strokeWidth={5} />
              <circle cx="189" cy="26" r="12" fill="#fc9566" />
              <path d="M124 91v25m42-50v50" />
            </g>
          ) : kind === 'book' ? (
            <g transform="rotate(6 155 75)">
              <path fill="#fda2b6" d="M81 43h148v79H81z" />
              <path fill="white" d="M87 34q35-7 68 6 33-13 68-6v79q-35-7-68 6-33-13-68-6z" />
              <path d="M155 40v79m-53-64 36 3m-36 14 23 2m46-16 36-3m-36 20 28-2" />
            </g>
          ) : (
            <g transform="rotate(-15 155 75)">
              <path d="M89 112l13-26 90-51 18 31-90 51z" fill="white" />
              <path d="M192 35l15-9q8-4 12 3l10 17q4 7-4 11l-15 9zM102 86l18 31m-5-38 18 30" fill="#c99ffa" />
              <path d="m126 95 72-41M89 112l12-1-6-10z" />
            </g>
          )}
          <path d="M59 52h16m-8-8v16m172 24h15m-7-8v16m-182 9-10 8m173-78 9-10" />
        </svg>
      )}
    </div>
  );
}

export function DirectionTools({directions}: {directions: ScriptDirection[]}) {
  const {open} = useFeedback();
  const [show, setShow] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const pair = directions.filter((d) => ids.includes(d.id));
  function combine() {
    if (pair.length !== 2) return;
    setShow(false);
    open({
      label: 'Kết hợp hai hướng',
      initial:
        'Kết hợp ' +
        pair.map((d) => d.id + ' “' + d.hook + '”').join(' và ') +
        ' thành một hướng mới. Giữ các hướng cũ, giải thích điểm mạnh của hướng kết hợp và chờ tôi chọn. ',
    });
  }
  return (
    <div className={s.moreActions}>
      <Button
        size="sm"
        icon={<Plus size={15} />}
        onClick={() =>
          open({
            label: 'Đề xuất thêm hướng',
            initial:
              'Đề xuất thêm một hướng khác, giữ các hướng hiện tại. Nếu cần, hãy đặt tên cho một hướng tự do mới. Giải thích lý do và chờ tôi chọn. ',
          })
        }
      >
        Đề xuất thêm hướng
      </Button>
      {directions.length >= 2 && (
        <Popover
          open={show}
          onOpenChange={(next) => {
            setShow(next);
            if (next) setIds([]);
          }}
          trigger={
            <Button size="sm" icon={<Combine size={15} />}>
              Kết hợp hai hướng
            </Button>
          }
        >
          <div className={s.combine}>
            <strong>Chọn hai hướng để kết hợp</strong>
            {directions.map((d, i) => (
              <label key={d.id}>
                <input
                  type="checkbox"
                  checked={ids.includes(d.id)}
                  disabled={pair.length === 2 && !ids.includes(d.id)}
                  onChange={(ev) => setIds(ev.target.checked ? [...ids, d.id] : ids.filter((id) => id !== d.id))}
                />
                <span>
                  {String(i + 1).padStart(2, '0')} · {d.hook}
                </span>
              </label>
            ))}
            <Button size="sm" variant="primary" disabled={pair.length !== 2} onClick={combine}>
              Soạn yêu cầu
            </Button>
          </div>
        </Popover>
      )}
      <Button
        size="sm"
        icon={<PenLine size={15} />}
        onClick={() => open({label: 'Hướng của tôi', initial: 'Thêm hướng tôi tự viết vào danh sách để tôi chọn. '})}
      >
        Viết hướng riêng
      </Button>
    </div>
  );
}
