import {useState} from 'react';
import {SearchX} from 'lucide-react';
import {findRecipes, recipes, type Recipe} from '../../../shared/recipes.ts';
import {Button, EmptyState, Input, Select} from '../../ui/index.ts';
import s from './RecipesTab.module.css';

const groups = [...new Set(recipes.map((r) => r.group))].sort((a, b) => a.localeCompare(b, 'vi'));
const options = (titles: string[]) => titles.map((label) => ({label, value: label}));
const all = 'Mọi mục đích',
  any = 'Mọi cường độ',
  length = 'Mọi thời lượng';

function Preview({item}: {item: Recipe}) {
  const [key, setKey] = useState(item.variants[0].key);
  const clip = item.variants.find((v) => v.key === key)!;
  const [broken, setBroken] = useState('');
  return (
    <aside className={s.detail} aria-label="Xem công thức">
      <div className={s.meta}>
        {item.group} · {item.energy} · Gợi ý {item.seconds} giây
      </div>
      <h3>{item.title}</h3>
      {item.variants.length > 1 && (
        <Select
          aria-label="Biến thể"
          value={key}
          onChange={setKey}
          options={item.variants.map((v) => ({label: v.label, value: v.key}))}
        />
      )}
      {broken === key ? (
        <p role="status">Không tải được clip. Bạn có thể mở mẫu gốc hoặc xem mô tả bên dưới.</p>
      ) : (
        <video
          key={key}
          src={clip.url}
          controls
          muted
          loop
          playsInline
          preload="metadata"
          aria-label={clip.label}
          onError={() => setBroken(key)}
        />
      )}
      <p>{item.intent}.</p>
      <h4>Khi dựng khung dọc</h4>
      <p>{item.guide}</p>
      <div className={s.links}>
        <a href={clip.url} target="_blank" rel="noreferrer">
          Mở clip mẫu ↗
        </a>
        <a href={item.source} target="_blank" rel="noreferrer">
          Hướng dẫn Shotcraft ↗
        </a>
      </div>
    </aside>
  );
}

export function RecipesTab() {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState(all);
  const [energy, setEnergy] = useState(any);
  const [duration, setDuration] = useState(length);
  const [id, setId] = useState('');
  const hits = findRecipes(query).filter(
    (r) =>
      (group === all || r.group === group) &&
      (energy === any || r.energy === energy) &&
      (duration === length ||
        (duration === 'Dưới 3 giây'
          ? r.seconds < 3
          : duration === '3–5 giây'
            ? r.seconds >= 3 && r.seconds <= 5
            : r.seconds > 5)),
  );
  const chosen = hits.find((r) => r.id === id) ?? hits[0];
  const reset = () => {
    setQuery('');
    setGroup(all);
    setEnergy(any);
    setDuration(length);
    setId('');
  };
  return (
    <div className={s.wrap}>
      <div className={s.filters}>
        <Input
          type="search"
          aria-label="Tìm theo ý đồ cảnh"
          placeholder="Ví dụ, tạo bài quảng cáo từng bước"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setId('');
          }}
        />
        <Select aria-label="Mục đích" value={group} onChange={setGroup} options={options([all, ...groups])} />
        <Select
          aria-label="Cường độ"
          value={energy}
          onChange={setEnergy}
          options={options([any, 'Nhẹ', 'Vừa', 'Mạnh'])}
        />
        <Select
          aria-label="Thời lượng gợi ý"
          value={duration}
          onChange={setDuration}
          options={options([length, 'Dưới 3 giây', '3–5 giây', 'Trên 5 giây'])}
        />
      </div>
      <div className={s.meta} role="status">
        {hits.length} công thức · {hits.reduce((n, r) => n + r.variants.length, 0)} biến thể · Video mẫu từ Shotcraft
      </div>
      {chosen ? (
        <div className={s.split}>
          <div className={s.list}>
            {hits.map((r) => (
              <button key={r.id} type="button" aria-pressed={chosen.id === r.id} onClick={() => setId(r.id)}>
                <strong>{r.title}</strong>
                <span>
                  {r.group} · {r.energy} · {r.seconds} giây
                </span>
              </button>
            ))}
          </div>
          <Preview key={chosen.id} item={chosen} />
        </div>
      ) : (
        <EmptyState
          icon={<SearchX size={26} />}
          title="Chưa tìm thấy công thức phù hợp"
          action={<Button onClick={reset}>Xóa bộ lọc</Button>}
        />
      )}
    </div>
  );
}
