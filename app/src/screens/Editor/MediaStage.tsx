import {useEffect, useRef, useState} from 'react';
import {needsFrameReview} from '../../../shared/workspace.ts';
import {useQuery} from '@tanstack/react-query';
import {ArrowRight, Check, Pause, Mic, Play, Sparkles, Images, AudioLines, Palette} from 'lucide-react';
import {useStopChat} from '../../api/chat.ts';
import {useStartTry, useTries, useVoices, useConfig, useMusic, useWorkflow} from '../../api/hooks.ts';
import {isLive, useJobs} from '../../api/events.ts';
import {useScript} from '../../api/script.ts';
import {api} from '../../api/client.ts';
import {Button, Chip, Select, Switch, toast} from '../../ui/index.ts';
import {useEditor} from './EditorContext.tsx';
import {useDecisionStatus, useFeedback} from './Feedback.tsx';
import {mediaSlots, SceneMediaButton} from './SceneMediaButton.tsx';
import {Thumb} from './SceneThumb.tsx';
import s from './Workspace.module.css';

export function FramePreference() {
  const {state, save} = useFeedback();
  return (
    <Switch
      label="Duyệt khung hình mẫu trước khi dựng"
      checked={state.reviewFrames}
      onChange={(reviewFrames) => void save({action: 'preferences', reviewFrames}).catch(() => {})}
    />
  );
}

function Audition({lines}: {lines: string[]}) {
  const {storyboard: sb, update} = useEditor();
  const voices = useVoices(),
    music = useMusic(),
    config = useConfig().data?.data;
  const [index, choose] = useState('0');
  const text = lines[Number(index)] ?? lines[0] ?? '';
  const voice = sb.voice ?? voices.data?.find((v) => v.isDefault)?.name ?? '';
  const speed = Number(sb.tts?.speed ?? config?.tts.speed ?? 1);
  const tries = useTries(),
    start = useStartTry();
  const running = useJobs().find((j) => j.kind === 'try' && isLive(j));
  const [last, setLast] = useState('');
  const trial = tries.data?.voice === voice && tries.data.text === text ? Object.values(tries.data.variants)[0] : undefined;
  const sample = trial && Number((trial.tts as {speed?: number})?.speed ?? 1) === speed ? trial : undefined;
  const sound = useRef<HTMLAudioElement>(null);
  const file = sb.music?.file;
  const volume = sb.music?.volume ?? config?.music.volume ?? 0.4,
    duck = sb.music?.duckTo ?? config?.music.duckTo ?? 0.1;
  const [mix, mixing] = useState(true);
  useEffect(() => {
    if (last && !running) {
      void tries.refetch();
      setLast('');
    }
  }, [running, last]);
  useEffect(() => {
    if (sound.current) sound.current.volume = Math.min(1, Math.max(0, volume));
  }, [volume, file]);
  const patch = (data: {volume?: number; duckTo?: number}) =>
    update((x) => ({
      ...x,
      music: x.music ? {...x.music, ...data, duckTo: Math.min(data.volume ?? volume, data.duckTo ?? duck)} : null,
    }));
  const trySample = () =>
    start.mutate(
      {voice, text, variants: [{...sb.tts, speed}]},
      {
        onSuccess: (job) => setLast(job.id),
        onError: (e) => toast({title: 'Không thể thử giọng', description: e.message, tone: 'error'}),
      },
    );
  const stop = () => {
    if (mix && sound.current) {
      sound.current.pause();
      sound.current.volume = Math.min(1, volume);
    }
  };
  return (
    <section id="media-audition" className={s.panel}>
      <h3>Giọng đọc & nhạc nền</h3>
      <div className={s.actions}>
        <Select
          aria-label="Chọn giọng"
          value={voice}
          options={(voices.data ?? []).map((v) => ({value: v.name, label: v.name}))}
          onChange={(v) => update((x) => ({...x, voice: v}))}
        />
        <label>
          Tốc độ {speed.toFixed(2)}×{' '}
          <input
            type="range"
            min=".6"
            max="1.5"
            step=".05"
            value={speed}
            onChange={(e) => {
              const value = e.target.valueAsNumber;
              update((x) => ({...x, tts: {...x.tts, speed: value}}));
            }}
          />
        </label>
        <label>
          Khoảng nghỉ {Number(sb.tts?.pauseAfter ?? config?.tts.pauseAfter ?? 0.3).toFixed(1)}s{' '}
          <input
            type="range"
            min="0"
            max="2"
            step=".1"
            value={Number(sb.tts?.pauseAfter ?? config?.tts.pauseAfter ?? 0.3)}
            onChange={(e) => {
              const pauseAfter = e.target.valueAsNumber;
              update((x) => ({...x, tts: {...x.tts, pauseAfter}}));
            }}
          />
        </label>
      </div>
      <div className={s.actions}>
        {!!lines.length && (
          <Select
            aria-label="Câu nghe thử"
            value={index}
            options={lines.map((l, i) => ({value: String(i), label: 'Câu ' + (i + 1) + ' · ' + l.slice(0, 46)}))}
            onChange={choose}
          />
        )}
        <Button
          size="sm"
          disabled={!voice || !text}
          loading={!!running || start.isPending}
          loadingText="Đang tạo giọng…"
          icon={<Mic size={15} />}
          onClick={trySample}
        >
          {sample ? 'Tạo lại bản thử' : 'Tạo bản nghe thử'}
        </Button>
      </div>
      {sample && (
        <audio
          controls
          aria-label="Lời thử"
          src={'/' + sample.file + '?v=' + tries.dataUpdatedAt}
          onPlay={() => {
            if (mix && sound.current) {
              sound.current.currentTime = 0;
              sound.current.volume = Math.min(volume, duck);
              void sound.current.play().catch(stop);
            }
          }}
          onPause={stop}
          onEnded={stop}
        />
      )}
      <div className={s.actions}>
        <Select
          aria-label="Chọn nhạc nền"
          value={file ?? 'none'}
          options={[{value: 'none', label: 'Không nhạc'}, ...(music.data ?? []).map((f) => ({value: f.name, label: f.name}))]}
          onChange={(v) => update((x) => ({...x, music: v === 'none' ? null : {...x.music, file: v, syncBeats:true, offset:0}}))}
        />
        {file && (
          <>
            <label>
              Âm lượng{' '}
              <input
                aria-label="Âm lượng nhạc"
                type="range"
                min="0"
                max="1"
                step=".01"
                value={volume}
                onChange={(e) => patch({volume: e.target.valueAsNumber})}
              />
            </label>
            <label>
              Khi có lời{' '}
              <input
                type="range"
                min="0"
                max={volume}
                step=".01"
                value={Math.min(volume, duck)}
                onChange={(e) => patch({duckTo: e.target.valueAsNumber})}
              />
            </label>
          </>
        )}
      </div>
      {file && (
        <>
          <audio controls aria-label="Nhạc nền" ref={sound} src={'/music/' + encodeURIComponent(file)} />
          <Switch
            label="Nghe nhạc cùng lời thử"
            checked={mix}
            onChange={(v) => {
              stop();
              mixing(v);
            }}
          />
        </>
      )}
      <div className={s.actions}>
        <Switch
          label="Hiệu ứng âm thanh"
          checked={sb.sfx !== null}
          onChange={(v) => update((x) => ({...x, sfx: v ? {} : null}))}
        />
        {sb.sfx !== null && (
          <label>
            Âm lượng hiệu ứng{' '}
            <input
              type="range"
              min="0"
              max="1"
              step=".01"
              value={sb.sfx?.volume ?? 0.5}
              onChange={(e) => {
                const volume = e.target.valueAsNumber;
                update((x) => ({...x, sfx: {...x.sfx, volume}}));
              }}
            />
          </label>
        )}
      </div>
    </section>
  );
}

export function MediaStage({navigate}: {navigate(n: number): void}) {
  const {slug, storyboard: sb, save: storySave} = useEditor();
  const script = useScript(slug).data;
  const {save, state, send, open} = useFeedback();
  const {run, count} = useDecisionStatus(slug);
  const stop = useStopChat();
  const [working, setWorking] = useState(false);
  const [style, changeStyle] = useState<string>();
  const frames = useQuery({
    queryKey: ['style-frame', slug],
    queryFn: ({signal}) => api<{version: number | null}>('/projects/' + slug + '/style-frame', {signal}),
    enabled: !!script?.check?.approved,
    refetchInterval: run ? 2500 : false,
  });
  const progress = useWorkflow(slug).data?.stages[2];
  useEffect(() => {
    if (!run && script?.check?.approved) void frames.refetch();
  }, [run?.id, state.style, script?.check?.hash]);
  const version = frames.data?.version;
  const approved = !!script?.check?.approved;
  const beats = script?.script?.beats ?? [];
  const scenes = sb.scenes.length
    ? sb.scenes
    : beats.map((b) => ({id: b.id, caption: b.text, media: state.picks[b.id] ? [{src: state.picks[b.id]}] : []}));
  const needsFrame = needsFrameReview(state, script?.check?.hash);
  const work = async (fn: () => Promise<unknown>) => {
    setWorking(true);
    try {
      await fn();
    } catch (e) {
      toast({title: 'Chưa thể tiếp tục', description: String(e), tone: 'error'});
    } finally {
      setWorking(false);
    }
  };
  const pause = () =>
    work(async () => {
      await save({action: 'preferences', paused: true});
      if (run) await stop.mutateAsync(run.id);
    });
  const resume = () =>
    work(async () => {
      await storySave.flush();
      await save({action: 'preferences', paused: false, style: style ?? state.style});
      await send(
        'Tiếp tục bước Hình ảnh & giọng từ trạng thái đã lưu. Tôn trọng lựa chọn trong workspace.json và storyboard. ' +
          (state.reviewFrames
            ? 'Tạo hoặc cập nhật preview/style.png theo kịch bản hiện tại và chờ duyệt mẫu nếu cần.'
            : 'Hoàn tất bản nháp và kiểm tra để tôi xem.'),
      );
    });
  const acceptFrame = () =>
    work(async () => {
      if (!script?.check || !version) return;
      await save({action: 'approveFrames', hash: script.check.hash, version});
      await send('Tôi duyệt khung hình mẫu. Tiếp tục dựng và kiểm tra bản nháp để tôi xem.');
    });
  const allowed = approved || (!script?.script && !script?.broken && !!sb.scenes.length);
  const go = (id: string) =>
    document.getElementById(id)?.scrollIntoView({
      block: 'start',
      behavior:
        document.documentElement.dataset.motion === 'full' && !matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'smooth'
          : 'instant',
    });
  return (
    <div className={s.scroll}>
      <div className={s.head}>
        <h2>Hình ảnh & giọng</h2>
        <Chip tone="accent">
          {!allowed
            ? 'Chờ kịch bản'
            : count
              ? 'Chờ bạn quyết định'
              : state.paused
                ? 'Tạm dừng'
                : needsFrame && version
                  ? 'Chờ duyệt mẫu'
                  : run
                    ? 'Đang chuẩn bị'
                    : sb.scenes.length
                      ? 'Đã có phân cảnh'
                      : 'Chờ chuẩn bị'}
        </Chip>
      </div>
      {!allowed ? (
        <section className={s.panel}>
          <p>Sau khi duyệt kịch bản, trợ lý sẽ tự chuẩn bị tư liệu, giọng đọc và nhạc.</p>
          <FramePreference />
          <div className={s.actions}>
            <Button onClick={() => navigate(beats.length ? 2 : 1)}>Về kịch bản</Button>
          </div>
        </section>
      ) : (
        <>
          <div className={s.shortcuts}>
            <button onClick={() => go('media-style')}>
              <Palette size={20} />
              <span>
                <b>Phong cách</b>
                <small>{state.reviewFrames ? (needsFrame ? 'Chờ bạn duyệt mẫu' : 'Đã duyệt mẫu') : 'Tự động theo dự án'}</small>
              </span>
            </button>
            <button onClick={() => go('media-assets')}>
              <Images size={20} />
              <span>
                <b>Tư liệu</b>
                <small>
                  {scenes.filter((sc) => mediaSlots(sc).length).length} / {scenes.length} cảnh có tư liệu
                </small>
              </span>
            </button>
            <button onClick={() => go('media-audition')}>
              <AudioLines size={20} />
              <span>
                <b>Giọng & nhạc</b>
                <small>Nghe thử và điều chỉnh</small>
              </span>
            </button>
          </div>
          <section id="media-style" className={s.panel}>
            <div className={s.spread}>
              <h3>{state.paused ? 'Điều chỉnh trước khi tiếp tục' : 'Chuẩn bị tự động'}</h3>
              {run && !state.paused ? (
                <Button size="sm" loading={working} onClick={pause} icon={<Pause size={15} />}>
                  Tạm dừng để chỉnh sửa
                </Button>
              ) : (
                <Button
                  loading={working}
                  disabled={!!run || !!state.decisions.length || storySave.dirty || storySave.state === 'saving'}
                  size="sm"
                  onClick={resume}
                  icon={<Play size={15} />}
                >
                  {state.paused ? 'Tiếp tục tự động' : sb.scenes.length ? 'Cập nhật bản nháp' : 'Bắt đầu chuẩn bị'}
                </Button>
              )}
            </div>
            <p>
              {sb.scenes.length ? sb.scenes.length + ' cảnh' : beats.length + ' câu đã duyệt'} · {sb.voice ?? 'Giọng mặc định'} ·{' '}
              {sb.music?.file ?? 'Không nhạc'}
            </p>
            {progress?.tasks.map((task, i) => (
              <div key={i} className={s.task} data-state={task.state}>
                <span>
                  {task.state === 'done'
                    ? '✓'
                    : task.state === 'doing'
                      ? count
                        ? 'Chờ bạn'
                        : run
                          ? 'Đang làm'
                          : 'Đang dở'
                      : task.state === 'blocked'
                        ? 'Cần xử lý'
                        : 'Chờ'}
                </span>
                <div>
                  <b>{task.title}</b>
                  {task.note && <small> · {task.note}</small>}
                </div>
              </div>
            ))}
            {approved && <FramePreference />}
            <div className={s.actions}>
              <input
                value={style ?? state.style}
                aria-label="Phong cách hình ảnh"
                placeholder="Phong cách, màu, kiểu chữ, phụ đề, nhịp dựng…"
                onChange={(e) => changeStyle(e.target.value)}
                maxLength={1000}
              />
              <Button
                size="sm"
                disabled={style === undefined || style === state.style}
                onClick={() => void work(() => save({action: 'preferences', style}))}
              >
                Lưu phong cách
              </Button>
              <Button
                size="sm"
                icon={<Sparkles size={15} />}
                onClick={() => open({label: 'Phong cách', initial: 'Đề xuất các phong cách hình ảnh phù hợp để tôi chọn. '})}
              >
                Nhờ AI đề xuất
              </Button>
            </div>
          </section>
          {approved && state.reviewFrames && (
            <section className={s.panel}>
              <h3>Khung hình mẫu</h3>
              {version ? (
                <a href={'/projects/' + slug + '/preview/style.png?v=' + version} target="_blank" rel="noreferrer">
                  <img
                    className={s.shot}
                    src={'/projects/' + slug + '/preview/style.png?v=' + version}
                    alt="Khung hình theo kịch bản đã duyệt"
                  />
                </a>
              ) : (
                <p>Chờ trợ lý tạo khung hình cho kịch bản hiện tại.</p>
              )}
              <div className={s.actions}>
                <Button size="sm" onClick={() => open({label: 'Khung hình mẫu', initial: 'Điều chỉnh khung hình mẫu. '})}>
                  Góp ý
                </Button>
                <Button
                  loading={working}
                  disabled={!version || !needsFrame || !!run || !!state.decisions.length}
                  icon={<Check size={16} />}
                  variant="primary"
                  onClick={acceptFrame}
                >
                  {needsFrame ? 'Duyệt mẫu và dựng' : 'Đã duyệt mẫu'}
                </Button>
              </div>
            </section>
          )}
          <section id="media-assets" className={s.panel}>
            <div className={s.spread}>
              <h3>Tư liệu từng cảnh</h3>
              {!!sb.scenes.length && (
                <Button size="sm" onClick={() => navigate(4)} icon={<ArrowRight size={15} />}>
                  Mở bước Dựng
                </Button>
              )}
            </div>
            {scenes.map((sc, i) => (
              <div key={sc.id} className={s.asset}>
                <span>
                  <Thumb scene={sc} bg={undefined} />
                </span>
                <div>
                  <small>
                    Cảnh {i + 1} ·{' '}
                    {mediaSlots(sc)
                      .map((x) => x.name)
                      .join(', ') || 'Đồ họa hoặc chờ chọn'}
                  </small>
                  <div>{sc.caption || beats.find((b) => b.id === sc.id)?.text || ('say' in sc ? sc.say : sc.id)}</div>
                </div>
                <SceneMediaButton id={sc.id} />
              </div>
            ))}
          </section>
          <Audition lines={beats.length ? beats.map((b) => b.text) : sb.scenes.map((sc) => sc.say ?? '').filter(Boolean)} />
        </>
      )}
    </div>
  );
}
