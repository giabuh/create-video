import {toast} from '../ui/index.ts';
import {api} from './client.ts';

type Problems = {errors?: string[]; warnings?: string[]};
let last = {text: '', at: 0};

/** Toast the validator's problems. The same text within 10 s is skipped (our own save and the file watcher both report it). */
export function showProblems({errors = [], warnings = []}: Problems): void {
  const text = [...errors, ...warnings].join('\n');
  if (!text || (text === last.text && Date.now() - last.at < 10_000)) return;
  last = {text, at: Date.now()};
  if (errors.length) {
    toast({group: 'validation-errors', title: 'Chưa cập nhật được video', description: errors.join('\n'), tone: 'error', duration: 10_000});
    return;
  }
  const notes = warnings.map(message => {
    const words = message.split('lời đọc có từ có thể đọc sai: ')[1];
    return words ? `Giọng đọc có thể phát âm sai “${words}”.` : message.replace(/^.*?: lời đọc /, 'Lời đọc ');
  });
  toast({group: 'voice-warnings', title: warnings.length > 1 ? `Cần kiểm tra ${warnings.length} chỗ trong lời đọc` : 'Kiểm tra lời đọc',
    description: [...new Set(notes)].join(' '), tone: 'info'});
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
