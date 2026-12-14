import {useState} from 'react';
import {Clapperboard} from 'lucide-react';
import type {SampleItem} from '../../../shared/types.ts';
import {useSamples} from '../../api/hooks.ts';
import {EmptyState, ErrorState, Segmented, Skeleton} from '../../ui/index.ts';
import s from './Effects.module.css';

type Group = SampleItem['group'];

function Card({it}: {it: SampleItem}): React.JSX.Element {
  const play = (v: HTMLVideoElement) => { void v.play().catch(() => {}); };
  const stop = (v: HTMLVideoElement) => { v.pause(); v.currentTime = 0; };
  return (
    <button type="button" className={s.card} aria-label={`${it.title}: ${it.description}`}
      onMouseEnter={(e) => play(e.currentTarget.querySelector('video')!)} onMouseLeave={(e) => stop(e.currentTarget.querySelector('video')!)}
      onFocus={(e) => play(e.currentTarget.querySelector('video')!)} onBlur={(e) => stop(e.currentTarget.querySelector('video')!)}>
      <div className={s.thumb}><video src={`/samples/${it.file}`} muted loop playsInline preload="metadata" aria-hidden /></div>
      <div className={s.meta}>
        <span className={s.title}>{it.title}</span>
        <span className={s.desc}>{it.description}</span>
        <span className={s.uses}>Dùng ở {it.uses} video</span>
      </div>
    </button>
  );
}

export function EffectsTab(): React.JSX.Element {
  const q = useSamples();
  const [group, setGroup] = useState<Group>('transition');
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (q.data?.missing) return <EmptyState icon={<Clapperboard size={28} />} title="Chưa có clip mẫu — chạy make samples" description="Lệnh này dựng các clip ngắn minh hoạ từng hiệu ứng vào thư mục samples/." />;
  const shown = (q.data?.items ?? []).filter((i) => i.group === group);
  return (
    <div className={s.stack}>
      <Segmented<Group> aria-label="Nhóm hiệu ứng" value={group} onChange={setGroup}
        options={[{value: 'transition', label: 'Chuyển cảnh'}, {value: 'anim', label: 'Kiểu xuất hiện'}, {value: 'motion', label: 'Thẻ chuyển động'}, {value: 'kit', label: 'Thành phần kit'}]} />
      <div className={s.grid} aria-busy={q.isPending}>
        {q.isPending && Array.from({length: 6}, (_, i) => (
          <div key={i} style={{display: 'flex', flexDirection: 'column', gap: 8}}><Skeleton height={220} radius={12} /><Skeleton height={14} width="70%" /><Skeleton height={12} width="50%" /></div>
        ))}
        {shown.map((i) => <Card key={`${i.group}/${i.name}`} it={i} />)}
      </div>
      {q.data && shown.length === 0 && <EmptyState icon={<Clapperboard size={28} />} title="Nhóm này chưa có clip mẫu" description="Chạy make samples để dựng lại." />}
    </div>
  );
}
