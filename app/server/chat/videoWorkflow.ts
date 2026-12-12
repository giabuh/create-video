import {existsSync} from 'node:fs';
import {readdir} from 'node:fs/promises';
import {safeJoin} from '../paths.ts';
import {runScript} from '../scriptTool.ts';
import type {AccessMode, Engine} from '../../shared/types.ts';

// Only route the current message. A pasted transcript or a handoff must not trigger a production run.
function referenceFor(text: string) {
  const query = text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');
  if (/^\/[\w-]+/.test(query)) return null; // explicitly chosen skill
  if (/\b(phu de|captions?|subtitles?|srt)\b/.test(query)) return 'captions';
  if (/\b(ban do|mapbox|maps?|geojson)\b/.test(query)) return 'maps';
  if (/\b(ma hoa|cat clip|cat video|trim|metadata|crop)\b/.test(query)) return 'multimedia';
  if (/\b(render|xuat (mp4|video|file))\b/.test(query)) return 'render';
  if (
    /\b(bo cuc|chuyen canh|hieu ung|hoat anh|animation|motion|chuyen dong|canh|font|chu|dung video|tao video|toi duyet kich ban)\b/.test(
      query,
    )
  )
    return 'markup';
  return null;
}

export async function videoWorkflow(slug: string | null, engine: Engine, text: string, access: AccessMode) {
  if (!slug || access === 'read') return '';
  const base = ' For video work follow .claude/skills/make-reel/SKILL.md at the current stage. Answer questions without starting production.';
  if (existsSync(safeJoin('projects', slug, 'script.json'))) {
    // Use the same approval hash as Prepare. Status alone is stale after a manual edit.
    const result = await runScript('show', slug).catch(() => null);
    if (!result?.reply.check?.approved)
      return base + ' Script approval is missing or stale. Resolve it before any style, scene, voice or render work.';
  } else {
    const audio = await readdir(safeJoin('projects', slug, 'audio')).catch(() => []);
    if (!audio.some(file => file.endsWith('.wav'))) return base + ' Start with script approval before any production work.';
  }
  const skill = referenceFor(text.replace(/^\[(?:cảnh|CTA)[^\]]*\]\s*/i, ''));
  const folder = engine === 'codex' ? '.agents' : '.claude';
  const ref = skill ? folder + '/skills/remotion-' + skill + '/SKILL.md' : '';
  return (
    base +
    ' For a draft, batch edits and run make draft P=projects/' +
    slug +
    '. Inspect the review sheets once, focusing on changed scenes. Fix concrete issues together. Avoid repeat reviews and intermediate MP4s.' +
    (ref ? ' For the requested video work use the relevant section of ' + ref + ' within project rules.' : '')
  );
}
