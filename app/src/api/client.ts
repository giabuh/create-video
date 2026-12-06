import type {ApiError} from '../../shared/types.ts';
import {showProblems} from './validation.ts';

export class HttpError extends Error {
  status: number;
  body: ApiError | null;
  constructor(status: number, body: ApiError | null) {
    super(body?.error ?? `HTTP ${status}`);
    this.name = 'HttpError';
    this.status = status;
    this.body = body;
  }
}

export async function api<T>(path: string, init: {method?: string; body?: unknown; signal?: AbortSignal} = {}): Promise<T> {
  const hasBody = init.body !== undefined;
  const res = await fetch(`/api${path}`, {
    method: init.method ?? (hasBody ? 'POST' : 'GET'),
    headers: hasBody ? {'Content-Type': 'application/json'} : undefined,
    body: hasBody ? JSON.stringify(init.body) : undefined,
    signal: init.signal,
  }).catch((e: unknown) => {
    if (e instanceof DOMException && e.name === 'AbortError') throw e; // caller cancelled: not a network failure
    throw new HttpError(0, {error: 'Không kết nối được tới server.'});
  });
  const text = await res.text();
  let json: unknown = null;
  if (text) { try { json = JSON.parse(text); } catch { /* non-JSON error page from a proxy */ } }
  if (!res.ok) throw new HttpError(res.status, json && typeof json === 'object' && 'error' in json ? (json as ApiError) : null);
  if (init.method === 'PUT' && /\/storyboard$/.test(path) && json) showProblems(json as {warnings?: string[]}); // saved with warnings
  return json as T;
}
