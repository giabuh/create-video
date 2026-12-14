import type {SceneTemplate, SceneTemplatesResponse} from '../../../shared/sceneTemplates.ts';
import type {MotionSpec, SceneSpec, Storyboard} from '../../../shared/types.ts';

const PREFIX = 'scene/';
const idOf = (m: MotionSpec | undefined): string | null =>
  typeof m?.component === 'string' && m.component.startsWith(PREFIX) ? m.component.slice(PREFIX.length) : null;

/** The scene template a scene is built from: its first motion layer with component "scene/<Id>". */
export function sceneTemplateOf(scene: SceneSpec | undefined): {id: string; layout: string | null} | null {
  for (const m of scene?.motion ?? []) {
    const id = idOf(m);
    if (id) return {id, layout: typeof m.props?.layout === 'string' ? m.props.layout : null};
  }
  return null;
}

/** Same rule as used_ids in tools/scenes.py (what export accepts): scene layers plus the video-wide motion track. */
export function usedTemplateIds(sb: Storyboard): Set<string> {
  const layers = [...sb.scenes.flatMap((sc) => sc.motion ?? []), ...(sb.motion ?? [])];
  return new Set(layers.map(idOf).filter((id): id is string => id !== null));
}

/** Pending scene templates this video uses, in library order. */
export function pendingUsed(sb: Storyboard, templates: SceneTemplate[]): SceneTemplate[] {
  const used = usedTemplateIds(sb);
  return templates.filter((t) => t.status === 'pending' && used.has(t.id));
}

/** The library list as an export confirmation sees it. `absent`: used ids the list lacks even though it was read again
 *  after they were first found missing (export accepts only templates that exist, so these are not new templates). */
export type TemplateLibrary = {data?: SceneTemplatesResponse; isError: boolean; absent?: ReadonlySet<string>};

/** What an export of this video would accept, as far as the app knows: 'none' when it uses no scene template (no need to
 *  read the library), 'loading', 'failed' (the library could not be read) or 'ready' with the pending templates it uses.
 *  A used id the list does not hold yet (a template made after the list was read) keeps it 'loading' until a newer read. */
export type PendingTemplates = {state: 'none' | 'loading' | 'failed' | 'ready'; list: SceneTemplate[]};
export function pendingTemplates(sb: Storyboard | undefined, library: TemplateLibrary): PendingTemplates {
  const used = sb ? usedTemplateIds(sb) : new Set<string>();
  if (!sb || !used.size) return {state: 'none', list: []};
  if (library.data && !missingIds(used, library.data).some((id) => !library.absent?.has(id))) {
    return {state: 'ready', list: pendingUsed(sb, library.data.templates)};
  }
  return {state: library.isError ? 'failed' : 'loading', list: []};
}

/** Used ids the library list does not hold. */
export function missingIds(used: Iterable<string>, data: SceneTemplatesResponse): string[] {
  const listed = new Set(data.templates.map((t) => t.id));
  return [...used].filter((id) => !listed.has(id));
}

/** Videos made before video styles keep their look: the style control is for videos that carry a style or use scene templates. */
export const usesVideoStyle = (sb: Storyboard): boolean => !!sb.videoStyle || usedTemplateIds(sb).size > 0;

/** The edit request sent for a scene after its scene template was rejected. It starts the same way for one template,
 *  whatever the reason, so a request already waiting or sent can be recognised. */
export const rejectRequestStart = (title: string): string => `Tôi đã loại mẫu cảnh "${title}" khỏi thư viện`;
export const rejectRequest = (title: string, reason: string): string =>
  `${rejectRequestStart(title)}${reason.trim() ? ` (lý do: ${reason.trim()})` : ''}. Hãy dựng lại cảnh này bằng một mẫu cảnh khác.`;
