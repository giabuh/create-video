import {toast} from '../ui/index.ts';
import {api} from './client.ts';

type Problems = {errors?: string[]; warnings?: string[]};
let last = {text: '', at: 0};

/** Toast the validator's problems. The same text within 10 s is skipped (our own save and the file watcher both report it). */
export function showProblems({errors = [], warnings = []}: Problems): void {
  const text = [...errors, ...warnings].join('\n');
  if (!text || (text === last.text && Date.now() - last.at < 10_000)) return;
  last = {text, at: Date.now()};
  toast(errors.length
    ? {title: 'Storyboard có lỗi', description: text, tone: 'error', duration: 15_000}
    : {title: `Cần chú ý (${warnings.length})`, description: text, tone: 'info', duration: 12_000});
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();
/** After projects/<slug>/storyboard.json changed on disk (AI edit or ours): validate it and toast problems. */
export function checkStoryboardFile(slug: string): void {
  clearTimeout(timers.get(slug));
  timers.set(slug, setTimeout(() => {
    timers.delete(slug);
    void api<Problems>(`/projects/${encodeURIComponent(slug)}/validate`).then(showProblems).catch(() => {});
  }, 800));
}
