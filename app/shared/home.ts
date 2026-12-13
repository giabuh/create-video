import type {ScriptStatus} from './types.ts';

/** Only summary information crosses the dashboard boundary, no media or conversation text. */
export type HomeStatus = {
  slug: string;
  status: ScriptStatus | null;
  mtime: number;
  pending: string[];
};
