import {safeJoin} from '../paths.ts';
import {workflow} from '../workflow.ts';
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
  const base = ' For video work follow .claude/skills/make-reel/SKILL.md at the current stage. Answer questions without starting production or writing progress.' +
    ` For changes first read python3 tools/workflow.py show projects/${slug}. Record each meaningful task via python3 tools/workflow.py task projects/${slug} <id> <stage> doing --by ${engine} --title "<Vietnamese action>" --why "<purpose>" then update that same task to done or blocked with --note and --beat or --scene where relevant.` +
    ' Show the checked draft and wait for the owner to request export after seeing it. Never infer script or export approval from unrelated feedback.';
  const progress = await workflow(safeJoin('projects', slug)).catch(() => null);
  const stage = progress ? ` Current project stage: ${progress.current}/6.` : '';
  if (progress?.current === 3 && !progress.canProduce)
    return base + stage + ' Script already approved. Read workspace.json and respect the pause or outstanding decisions. If only visual approval is pending, produce preview/style.png and wait for the owner.';
  if (!progress?.canProduce)
    return base + stage + ' Script approval is missing or stale. Resolve it before any style, scene, voice or render work.';
  const skill = referenceFor(text.replace(/^\[(?:cảnh|CTA)[^\]]*\]\s*/i, ''));
  const folder = engine === 'codex' ? '.agents' : '.claude';
  const ref = skill ? folder + '/skills/remotion-' + skill + '/SKILL.md' : '';
  return (
    base + stage +
    ' For a draft, batch edits and run make draft P=projects/' +
    slug +
    '. Inspect the review sheets once, focusing on changed scenes. Fix concrete issues together. Avoid repeat reviews and intermediate MP4s.' +
    (ref ? ' For the requested video work use the relevant section of ' + ref + ' within project rules.' : '')
  );
}
