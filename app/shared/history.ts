import type {Engine} from './types.ts';

export type HistoryPoint = {
  id: string;
  at: number;
  actor: Engine | 'creator' | 'assistant';
  label: string;
  files: string[];
  approved: boolean;
  pinned: boolean;
  bytes: number;
};
export type HistoryUsage = {
  slug: string;
  ordinary: number;
  ordinaryBytes: number;
  protected: number;
  protectedBytes: number;
  indexBytes: number;
};
export type HistoryPart = {
  id: string;
  label: string;
  current: string | null;
  saved: string | null;
};
export type HistoryDetail = {
  parts: HistoryPart[];
  missing: string[];
};
