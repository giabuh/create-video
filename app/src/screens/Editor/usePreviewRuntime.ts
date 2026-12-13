import {useQuery} from '@tanstack/react-query';
import {qk} from '../../api/hooks.ts';
import type {RenderProps} from '../../../shared/types.ts';

type Runtime = typeof import('../../previewRuntime.ts');

async function previewEntry(): Promise<string> {
  const response = await fetch('/assets/preview.json', {cache: 'no-cache'});
  const manifest = await response.json();
  const file = manifest['src/previewRuntime.ts']?.file;
  if (typeof file !== 'string' || !/^assets\/[\w.-]+\.js$/.test(file)) throw new Error('Missing preview entry');
  return '/' + file;
}

export function usePreviewRuntime(slug: string) {
  // The server signals a finished manifest via SSE. The slow check covers
  // missed events, and errors retry quickly during a rebuild.
  const entry = useQuery({
    queryKey: qk.previewEntry, queryFn: previewEntry, enabled: import.meta.env.PROD,
    refetchInterval: query => query.state.status === 'error' ? 2000 : 60_000,
    refetchOnWindowFocus: 'always', staleTime: 0,
  });
  const file = entry.data;
  return useQuery({
    queryKey: ['previewRuntime', slug, file],
    enabled: import.meta.env.DEV || !!file || entry.isError,
    queryFn: async () => {
      const runtime: Runtime = file ? await import(/* @vite-ignore */ file) : await import('../../previewRuntime.ts');
      await runtime.loadVideoMotion(slug);
      return {runtime, file};
    },
    placeholderData: previous => previous,
    staleTime: Infinity,
    refetchInterval: query => query.state.status === 'error' ? 3000 : false,
  });
}

export function canPreview(runtime: Pick<Runtime, 'hasMotion'>, props: RenderProps): boolean {
  const available = (item: {component: string}) => runtime.hasMotion(item.component);
  return props.scenes.every(scene => (scene.motion ?? []).every(available)) && (props.overlays ?? []).every(available);
}
