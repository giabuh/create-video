import {readdir, rm} from 'node:fs/promises';
import path from 'node:path';

// Leftovers of an interrupted render: reel-vN.tmp.mp4 / .lim.mp4, chunk parts (.N.mp4, .mp4.ts, .aac), also under a .tmp.mp4 prefix.
const TEMP = /^reel-v\d+(?:\.tmp\.mp4|\.lim\.mp4|(?:\.tmp\.mp4)?\.\d+\.(?:mp4(?:\.ts)?|aac))$/;

/** Deletes temp render files in projects/<slug>/; returns the deleted paths. Run at boot, before any job exists. */
export async function sweepTempRenders(projectsDir: string): Promise<string[]> {
  const deleted: string[] = [];
  const slugs = await readdir(projectsDir, {withFileTypes: true}).catch(() => []);
  for (const s of slugs) {
    if (!s.isDirectory()) continue;
    const dir = path.join(projectsDir, s.name);
    for (const f of await readdir(dir).catch(() => [] as string[])) {
      if (!TEMP.test(f)) continue;
      await rm(path.join(dir, f), {force: true});
      deleted.push(path.join(dir, f));
    }
  }
  return deleted;
}
