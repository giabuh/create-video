import {readFileSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {findMedia} from '../app/shared/search.ts';

const usage = 'usage: node tools/media.mjs "<query>" [--type image|video] [--orientation portrait|landscape|square] [--all]';
const choices = {'--type': ['image', 'video'], '--orientation': ['portrait', 'landscape', 'square']};
const args = process.argv.slice(2);
if (!args.length) { console.error(usage); process.exit(2); }
const q = {text: ''}, words = [];
let all = false;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--all') all = true;
  else if (a in choices) {
    const v = args[++i];
    if (!choices[a].includes(v)) { console.error(usage); process.exit(2); }
    q[a.slice(2)] = v;
  } else if (a.startsWith('--')) { console.error(usage); process.exit(2); }
  else words.push(a);
}
q.text = words.join(' ');

const root = path.join(import.meta.dirname, '..');
const index = JSON.parse(readFileSync(path.join(root, 'library', 'media-index.json'), 'utf8'));
// distinct projects per media file, from storyboard scene media (as usageMap + projectCounts in the app)
const projects = {};
const dirs = (() => { try { return readdirSync(path.join(root, 'projects'), {withFileTypes: true}); } catch { return []; } })();
for (const d of dirs.filter((d) => d.isDirectory())) {
  let sb;
  try { sb = JSON.parse(readFileSync(path.join(root, 'projects', d.name, 'storyboard.json'), 'utf8')); } catch { continue; }
  for (const scene of sb?.scenes ?? []) for (const m of scene?.media ?? []) if (m?.src) (projects[m.src] ??= new Set()).add(d.name);
}
const counts = Object.fromEntries(Object.entries(projects).map(([n, s]) => [n, s.size]));

const hits = findMedia(index, counts, q);
const rows = (all ? hits : hits.slice(0, 8)).map(({name}) => {
  const e = index[name];
  return {name, type: e.type, orientation: e.orientation, duration: e.duration, description: e.description, tags: e.tags ?? [], uses: counts[name] ?? 0};
});
console.log(JSON.stringify(rows, null, 2));
