import {useMutation, useQuery, useQueryClient, type UseMutationResult, type UseQueryResult} from '@tanstack/react-query';
import type {ScriptPayload} from '../../shared/types.ts';
import {api, type HttpError} from './client.ts';
import {qk} from './hooks.ts';

const enc = encodeURIComponent;
export type ScriptAction = {action: 'choose'; id: string; rev: string} | {action: 'approve'; rev: string}
  | {action:'edit'; target:'beats'|'directions'; id:string; field:'hook'|'premise'|'text'|'onScreen'|'visual'; value:string; rev:string};

export const useScript = (slug: string): UseQueryResult<ScriptPayload, HttpError> =>
  useQuery({queryKey: qk.script(slug), queryFn: ({signal}) => api<ScriptPayload>(`/projects/${enc(slug)}/script`, {signal})});

/** Chọn / Duyệt. On failure (409 = the agent rewrote the script meanwhile) the view reloads so the owner sees the current version. */
export function useScriptAction(slug: string): UseMutationResult<ScriptPayload, HttpError, ScriptAction> {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({action, ...body}: ScriptAction) => api<ScriptPayload>(`/projects/${enc(slug)}/script/${action}`, {body}),
    onSuccess: (p) => { qc.setQueryData(qk.script(slug), p); },
    onError: () => { void qc.invalidateQueries({queryKey: qk.script(slug)}); },
  });
}
