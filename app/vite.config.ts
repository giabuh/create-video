import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

const here = import.meta.dirname;
const repo = path.resolve(here, '..');
const api = `http://127.0.0.1:${process.env.REEL_API_PORT ?? 5316}`;
const videosIndex = path.join(repo, 'studio/src/videos/index.ts');
export default defineConfig({
  plugins: [react(), {
    // studio's generated videos/index.ts imports every video's components; the preview loads them per video instead
    name: 'lazy-video-motion', enforce: 'pre',
    transform(_code, id) {
      // Prepare updates this registry for a new video. Its import is redirected
      // below, so Vite watch otherwise never re-expands the glob for new folders.
      if (id === path.join(here, 'src/videoMotion.ts')) this.addWatchFile(videosIndex);
    },
    async resolveId(source, importer, options) {
      if (!/(^|\/)videos(\/index(\.ts)?)?$/.test(source)) return null;
      const r = await this.resolve(source, importer, {...options, skipSelf: true});
      return r?.id === videosIndex ? path.join(here, 'src/videoMotion.ts') : null;
    },
  }],
  // Let an open Editor find the current hashed preview entry after each production rebuild.
  build: {
    manifest: 'assets/preview.json',
    // A second entry keeps shared imports out of index.html's module. Importing a
    // rebuilt player must never run the app bootstrap or create another React root.
    rolldownOptions: {input: ['index.html', 'src/previewRuntime.ts'], preserveEntrySignatures: 'strict'},
  },
  resolve: {
    alias: {'@studio': path.join(repo, 'studio/src')},
    dedupe: ['react', 'react-dom', 'remotion', '@remotion/media', '@remotion/google-fonts', '@remotion/player'],
  },
  server: {
    port: Number(process.env.REEL_UI_PORT ?? 5317), strictPort: true, host: '127.0.0.1',
    fs: {allow: [here, path.join(repo, 'studio'), path.join(repo, 'node_modules')]}, // not the whole repo: config.json etc. must not be readable via /@fs
    // '/library' and '/voices' are also SPA routes: proxy only paths with a file part below the root (prefix keys would swallow the pages)
    proxy: {'/api': {target: api}, '^/(library|music|sfx|brands|projects|voices|samples)/': {target: api}},
  },
  // `npm start` serves the production build (dev React makes the Player drop frames); proxy is inherited from server.
  preview: {port: Number(process.env.REEL_UI_PORT ?? 5317), strictPort: true, host: '127.0.0.1'},
});
