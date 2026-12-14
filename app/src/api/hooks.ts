import {useMutation, useQuery, useQueryClient, type QueryClient, type UseMutationResult, type UseQueryResult} from '@tanstack/react-query';
import type {
  BrandFile, BrandSummary, Config, DriveStatus, Job, Json, LibraryEntry, LibraryResponse, MusicFile, SamplesResponse, PreviewResult, ProjectDetail, ProjectMeta,
  ProjectSummary, Tries, Versioned, VideoWorkflow, VoiceInfo,
} from '../../shared/types.ts';
import type {RecipeLikes, SceneAction, SceneTemplate, SceneTemplatePendingCount, SceneTemplatesResponse} from '../../shared/sceneTemplates.ts';
import {toast} from '../ui/index.ts';
import {api, type HttpError} from './client.ts';
import {dropJob} from './events.ts';
import {toastSaveError} from './saveError.ts';

export const qk = {
  previewEntry: ['previewEntry'],
  projects: ['projects'], project: (slug: string) => ['project', slug] as const, library: ['library'], samples: ['samples'], music: ['music'], sfx: ['sfx'], voices: ['voices'],
  tries: ['tries'], drive: (slug: string) => ['drive', slug] as const, config: ['config'], brands: ['brands'], templates: ['templates'], jobs: ['jobs'],
  home: ['projects', 'home'],
  workspace: (slug: string) => ['workspace', slug] as const,
  history: (slug: string) => ['history', slug] as const,
  historyUsage: ['history-usage'],
  variants: ['variants'] as const,
  workflow: (slug: string) => ['workflow', slug] as const,
  script: (slug: string) => ['script', slug] as const,
  sceneTemplates: ['scene-templates'], sceneTemplatePending: ['scene-templates', 'pending-count'], recipeLikes: ['recipe-likes'],
} as const;

const useGet = <T>(key: readonly unknown[], path: string): UseQueryResult<T> => useQuery({queryKey: key, queryFn: ({signal}) => api<T>(path, {signal})});
const enc = encodeURIComponent;
const post = <T, V = void>(path: (v: V) => string, body?: (v: V) => unknown) => (v: V) => api<T>(path(v), {method: 'POST', body: body?.(v)});
const invalidate = (qc: QueryClient, ...keys: readonly (readonly unknown[])[]) => Promise.all(keys.map((queryKey) => qc.invalidateQueries({queryKey})));

export const useProjects = () => useGet<ProjectSummary[]>(qk.projects, '/projects');
export const useWorkflow = (slug: string) => useGet<VideoWorkflow>(qk.workflow(slug), `/projects/${enc(slug)}/workflow`);
export const useProject = (slug: string) => useGet<ProjectDetail>(qk.project(slug), `/projects/${enc(slug)}`);

export function useCreateProject(): UseMutationResult<ProjectSummary, HttpError, {name: string; template?: string; kind?: 'ad' | 'knowledge'; videoStyle?: string; brand?: string; voice?: string; targetSeconds?: number; pageIds?:string[]; format?: 'doc' | 'ngang'}> {
  const qc = useQueryClient();
  return useMutation({mutationFn: (b) => api('/projects', {method: 'POST', body: b}), onSuccess: () => invalidate(qc, qk.projects)});
}
export function usePreview(slug: string): UseMutationResult<PreviewResult, HttpError, void> {
  return useMutation({mutationFn: post(() => `/projects/${enc(slug)}/preview`)});
}
/** Writes the video style as its own point in the project history, then re-reads the project so the Editor adopts it. */
export function useSetVideoStyle(slug: string): UseMutationResult<{mtime: number; videoStyle: string}, HttpError, string> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (videoStyle) => api(`/projects/${enc(slug)}/video-style`, {method: 'PUT', body: {videoStyle}}),
    onSuccess: () => invalidate(qc, qk.project(slug)),
  });
}
export function useStartVoice(slug: string): UseMutationResult<Job, HttpError, void> {
  return useMutation({mutationFn: post(() => `/projects/${enc(slug)}/voice`)});
}
export function useStartRender(slug: string): UseMutationResult<Job, HttpError, void> {
  return useMutation({mutationFn: post(() => `/projects/${enc(slug)}/render`, () => ({}))});
}
export function useApprove(slug: string): UseMutationResult<{meta: ProjectMeta; commit: string | null; job: Job}, HttpError, {version: string; name: string}> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: post((_v: {version: string; name: string}) => `/projects/${enc(slug)}/approve`, (b) => b),
    onSuccess: () => invalidate(qc, qk.project(slug), qk.projects),
  });
}

const useByIdMutation = (key: readonly unknown[], path: (id: string) => string, method: 'DELETE' | 'POST'): UseMutationResult<unknown, HttpError, string> => {
  const qc = useQueryClient();
  return useMutation<unknown, HttpError, string>({mutationFn: (id) => api(path(id), {method}), onSuccess: () => qc.invalidateQueries({queryKey: key})});
};

export const useLibrary = () => useGet<LibraryResponse>(qk.library, '/library');

export function useSaveLibraryEntry(): UseMutationResult<{mtime: number}, HttpError, {name: string; entry: LibraryEntry; baseMtime: number}, {prev: LibraryResponse | undefined}> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({name, entry, baseMtime}) => api(`/library/${enc(name)}`, {method: 'PUT', body: {entry, baseMtime}}),
    onMutate: async ({name, entry}) => {
      await qc.cancelQueries({queryKey: qk.library});
      const prev = qc.getQueryData<LibraryResponse>(qk.library);
      if (prev) qc.setQueryData<LibraryResponse>(qk.library, {...prev, data: {...prev.data, [name]: entry}});
      return {prev};
    },
    onSuccess: ({mtime}) => qc.setQueryData<LibraryResponse>(qk.library, (d) => d && {...d, mtime}),
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.library, ctx.prev);
      toastSaveError(e, 'Không lưu được thư viện');
      void invalidate(qc, qk.library);
    },
  });
}
export function useMediaHistory(name: string | null) {
  const query = useQuery({
    queryKey: ['history-references', name], enabled: !!name, retry: false, gcTime: 0,
    queryFn: ({signal}) => api<string[]>('/history/references/' + enc(name!), {signal}),
  });
  const slugs = query.data ?? [];
  return {
    loading: query.isFetching,
    query: slugs.length ? '?history=' + enc(slugs.join(',')) : '',
    warning: query.error ? ' Chưa kiểm tra được lịch sử. Tệp dùng trong mốc đã lưu sẽ được giữ lại.'
      : slugs.length ? ' Mốc khôi phục của ' + slugs.join(', ') + ' dùng tệp này. Khi khôi phục, bạn sẽ phải bổ sung lại tệp.' : '',
  };
}
export function useDeleteLibraryEntry(history = ''): UseMutationResult<void, HttpError, string> {
  const qc = useQueryClient();
  return useMutation({mutationFn: (name) => api(`/library/${enc(name)}` + history, {method: 'DELETE'}), onSuccess: () => invalidate(qc, qk.library),
    onError: (e) => toastSaveError(e, 'Không xoá được', {conflict: false})});
}

export const useSamples = () => useGet<SamplesResponse>(qk.samples, '/samples');
/** Each read runs tools/scenes.py on the server: a screen that may not need the library passes `enabled`. */
export const useSceneTemplates = (enabled = true): UseQueryResult<SceneTemplatesResponse> =>
  useQuery({queryKey: qk.sceneTemplates, queryFn: ({signal}) => api<SceneTemplatesResponse>('/scene-templates', {signal}), enabled});
/** How many scene templates wait for a decision: a cheap read (the server answers from its last list while the library is unchanged). */
export const useSceneTemplatePendingCount = () => useGet<SceneTemplatePendingCount>(qk.sceneTemplatePending, '/scene-templates/pending-count');
/** Accept, reject or restore a scene template. Not optimistic: the list changes only once the server has recorded the decision. */
export function useSceneDecision(): UseMutationResult<SceneTemplate, HttpError, {id: string; action: SceneAction; reason?: string}> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({id, action, reason}) => api(`/scene-templates/${enc(id)}/${action}`, {method: 'POST', body: action === 'reject' ? {reason: reason ?? ''} : undefined}),
    onSuccess: (t) => {
      qc.setQueryData<SceneTemplatesResponse>(qk.sceneTemplates, (d) => d && {...d, templates: d.templates.map((x) => (x.id === t.id ? t : x))});
      void invalidate(qc, qk.sceneTemplatePending);
    },
    // the decision may have been recorded even though the reply failed (the list is re-read after the write): show what is on disk
    onError: () => { void invalidate(qc, qk.sceneTemplates); },
  });
}
export const useRecipeLikes = () => useGet<RecipeLikes>(qk.recipeLikes, '/recipes/likes');
export function useSetRecipeLike(): UseMutationResult<RecipeLikes, HttpError, {id: string; liked: boolean}, {prev: RecipeLikes | undefined}> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({id, liked}) => api(`/recipes/likes/${enc(id)}`, {method: 'PUT', body: {liked}}),
    onMutate: async ({id, liked}) => {
      await qc.cancelQueries({queryKey: qk.recipeLikes});
      const prev = qc.getQueryData<RecipeLikes>(qk.recipeLikes);
      qc.setQueryData<RecipeLikes>(qk.recipeLikes, {liked: [...(prev?.liked ?? []).filter((x) => x !== id), ...(liked ? [id] : [])]});
      return {prev};
    },
    onSuccess: (d) => qc.setQueryData(qk.recipeLikes, d),
    onError: (_e, {liked}, ctx) => {
      qc.setQueryData<RecipeLikes>(qk.recipeLikes, ctx?.prev ?? {liked: []});
      void invalidate(qc, qk.recipeLikes);
      toast({title: liked ? 'Chưa lưu được lượt thích' : 'Chưa bỏ được lượt thích', description: 'Hãy thử lại.', tone: 'error'});
    },
  });
}
export const useMusic = () => useGet<MusicFile[]>(qk.music, '/music');
export const useSfx = () => useGet<MusicFile[]>(qk.sfx, '/sfx');
export const useDeleteSfx = (history = '') => useByIdMutation(qk.sfx, (name) => `/sfx/${enc(name)}` + history, 'DELETE');
export const useDeleteMusic = (history = '') => useByIdMutation(qk.music, (name) => `/music/${enc(name)}` + history, 'DELETE');
export const useVoices = () => useGet<VoiceInfo[]>(qk.voices, '/voices');
export const useTries = () => useGet<Tries | null>(qk.tries, '/voices/tries');
export function useStartTry(): UseMutationResult<Job, HttpError, {voice: string; text: string; variants: Json[]}> {
  return useMutation({mutationFn: (b) => api('/voices/try', {method: 'POST', body: b})});
}

export const useConfig = () => useGet<Versioned<Config>>(qk.config, '/config');
export function useSaveConfig(): UseMutationResult<{mtime: number}, HttpError, {config: Config; baseMtime: number}> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b) => api('/config', {method: 'PUT', body: b}),
    onSuccess: ({mtime}, {config}) => qc.setQueryData<Versioned<Config>>(qk.config, {data: config, mtime}),
  });
}

export const useBrands = () => useGet<BrandSummary[]>(qk.brands, '/brands');
export function useSaveBrand(): UseMutationResult<{mtime: number}, HttpError, {id: string; brand: BrandFile; baseMtime: number}> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({id, brand, baseMtime}) => api(`/brands/${enc(id)}`, {method: 'PUT', body: {brand, baseMtime}}),
    onSuccess: ({mtime}, {id, brand}) => qc.setQueryData<BrandSummary[]>(qk.brands, (l) => l?.map((b) => (b.id === id ? {...b, brand, mtime} : b))),
  });
}
export const useDeleteBrand = () => useByIdMutation(qk.brands, (id) => `/brands/${enc(id)}`, 'DELETE');
export const useLogoCutout = () => useByIdMutation(qk.brands, (id) => `/brands/${enc(id)}/logo-cutout`, 'POST');
export function useCreateBrand(): UseMutationResult<BrandSummary, HttpError, string> {
  const qc = useQueryClient();
  return useMutation({mutationFn: (name) => api('/brands', {method: 'POST', body: {name}}), onSuccess: () => invalidate(qc, qk.brands)});
}

export const useTemplates = () => useGet<string[]>(qk.templates, '/templates');

export function useCancelJob(): UseMutationResult<Job, HttpError, string> {
  return useMutation({
    mutationFn: (id) => api(`/jobs/${enc(id)}/cancel`, {method: 'POST'}),
    onError: (e, id) => {
      if (e.status === 404) dropJob(id); // server restarted: the job died with it, so the card is a ghost
      else toast({title: 'Không huỷ được', description: e.message, tone: 'error'});
    },
  });
}
export function useOpenFolder(): UseMutationResult<void, HttpError, string> {
  return useMutation({mutationFn: (path) => api('/open', {method: 'POST', body: {path}})});
}

export function usePublish(slug: string): UseMutationResult<Job, HttpError, {version: string; name: string}> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: post((_v: {version: string; name: string}) => `/projects/${enc(slug)}/publish`, (b) => b),
    onSettled: () => invalidate(qc, qk.project(slug), qk.projects),
  });
}
export function useDeleteRender(slug: string): UseMutationResult<{driveJob?: Job}, HttpError, {version: string; drive: boolean}> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({version, drive}) => api(`/projects/${enc(slug)}/renders/${enc(version)}?drive=${drive ? 1 : 0}`, {method: 'DELETE'}),
    onSettled: () => invalidate(qc, qk.project(slug), qk.projects),
  });
}

export const useDriveStatus = (slug: string) => useGet<DriveStatus>(qk.drive(slug), `/projects/${enc(slug)}/drive`);
export function useDriveDelete(slug: string): UseMutationResult<Job, HttpError, {version: string}> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: post(({version}: {version: string}) => `/projects/${enc(slug)}/drive-delete`, (b) => b),
    onSettled: () => invalidate(qc, qk.project(slug), qk.drive(slug)),
  });
}

export function useDeleteProject(slug: string): UseMutationResult<Job, HttpError, {upload?: string[]} | void> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b) => api(`/projects/${enc(slug)}`, {method: 'DELETE', body: b ?? undefined}),
    onSettled: () => invalidate(qc, qk.project(slug), qk.projects),
  });
}
export function useCancelDelete(slug: string): UseMutationResult<{ok: true}, HttpError, void> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: post(() => `/projects/${enc(slug)}/delete-cancel`),
    onSettled: () => invalidate(qc, qk.project(slug), qk.projects),
  });
}
