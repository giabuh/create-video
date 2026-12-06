import {serve} from '@hono/node-server';
import {createApp} from './app.ts';
import {ChatService} from './chat/service.ts';
import {EventBus} from './events.ts';
import {JobQueue} from './jobs.ts';
import {openFolder} from './procs.ts';
import {resetInterruptedUploads} from './publish.ts';
import {prewarmServeUrl} from './render.ts';
import {repoRoot} from './paths.ts';
import {sweepTempRenders} from './sweep.ts';
import path from 'node:path';
import {startWatcher} from './watcher.ts';
import {VoiceWorker} from './voiceWorker.ts';

const API_PORT = Number(process.env.REEL_API_PORT ?? 5316);
const UI_PORT = Number(process.env.REEL_UI_PORT ?? 5317);
// extra UI ports allowed by the host guard, e.g. a second Vite for side-by-side comparison
const EXTRA_PORTS = (process.env.REEL_EXTRA_PORTS ?? '').split(',').filter(Boolean).map(Number);
await resetInterruptedUploads();
await sweepTempRenders(path.join(repoRoot(), 'projects')); // before any job exists: every temp render file is a leftover
const bus = new EventBus();
const jobs = new JobQueue(bus);
const worker = new VoiceWorker(bus);
const chat = new ChatService(bus);
worker.start();
const stopWatcher = startWatcher(bus);
// pre-warm the last video's Remotion bundle so its next render does not pay for it (cached by slug and studio/src mtimes)
let prewarm: NodeJS.Timeout | undefined;
bus.subscribe(e => {
  if (e.type !== 'changed' || !e.path.startsWith('studio/src/')) return;
  if (jobs.running().some(j => j.kind === 'render')) return; // re-bundling deletes the bundle a running render reads
  clearTimeout(prewarm);
  prewarm = setTimeout(() => { prewarmServeUrl().catch(err => console.error('prewarm failed:', err instanceof Error ? err.message : err)); }, 3000);
});
const server = serve({fetch: createApp({bus, jobs, worker, ports: [API_PORT, UI_PORT, ...EXTRA_PORTS], chat}).fetch, hostname: '127.0.0.1', port: API_PORT});
console.log(`Reel Studio: http://127.0.0.1:${UI_PORT}`);

for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, async () => {
  stopWatcher(); clearTimeout(prewarm); jobs.abortAll();
  for (let i = 0; i < 30 && jobs.running().length; i++) await new Promise(r => setTimeout(r, 100)); // let aborted jobs clean their temp files
  worker.stop(); chat.stopAll(); server.close(); process.exit(0);
});

if (process.env.NO_OPEN !== '1' && process.env.REEL_DEV !== '1') {
  void (async () => {
    for (let i = 0; i < 60; i++) {
      if (await fetch(`http://127.0.0.1:${UI_PORT}`, {signal: AbortSignal.timeout(2000)}).then(() => true, () => false)) { openFolder(`http://127.0.0.1:${UI_PORT}`); return; } // xdg-open takes URLs too
      await new Promise(r => setTimeout(r, 500));
    }
  })();
}
