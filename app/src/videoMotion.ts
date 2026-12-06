// Per-video motion components for the app preview: vite.config.ts points studio's generated videos/index.ts here, so a
// video's components load as their own chunk when its editor opens instead of every video's sitting in the main bundle.
import type {MotionDef} from '@studio/motion/schema';

export const VIDEO_MOTION: Record<string, MotionDef> = {}; // MotionLayer looks components up here at render time
const modules = import.meta.glob<{MOTION: Record<string, MotionDef>}>('../../studio/src/videos/*/index.ts');

/** Adds the slug's components as "<slug>/<Name>"; a video without its own folder has none. */
export async function loadVideoMotion(slug: string): Promise<void> {
  const load = modules[`../../studio/src/videos/${slug}/index.ts`];
  if (!load) return;
  const {MOTION} = await load();
  for (const [name, def] of Object.entries(MOTION)) VIDEO_MOTION[`${slug}/${name}`] = def;
}
