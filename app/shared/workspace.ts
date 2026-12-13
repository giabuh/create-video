import type {Engine} from './types.ts';

export type NoteTarget = {
  label: string;
  beat?: string;
  scene?: string;
  context?: string;
  at?: number;
  until?: number;
};
export type ProjectNote = NoteTarget & {
  id: string;
  text: string;
  imageName?: string;
  sent?: {chatId: string; engine: Engine; at: number};
};
export type Proposal = {
  id: string;
  target: 'directions' | 'beats';
  item: string;
  original: string;
  options: string[];
  reason: string;
  engine: Engine;
};
export type Decision = {id: string; title: string; options: string[]; engine: Engine};
export type Workspace = {
  reviewFrames: boolean;
  framesApproved: string;
  styleChangedAt?: number;
  paused: boolean;
  style: string;
  notes: ProjectNote[];
  decisions: Decision[];
  proposals: Proposal[];
  answers: Record<string, string>;
  recommended?: string;
  picks: Record<string, string>;
};
export const needsFrameReview = (state: Workspace, scriptHash: string | undefined) =>
  state.reviewFrames && state.framesApproved !== scriptHash;

export const emptyWorkspace = (): Workspace => ({
  reviewFrames: false,
  framesApproved: '',
  paused: false,
  style: '',
  notes: [],
  decisions: [],
  proposals: [],
  answers: {},
  picks: {},
});
export type WorkspaceCommand =
  | {action: 'preferences'; reviewFrames?: boolean; paused?: boolean; style?: string}
  | {action: 'approveFrames'; hash: string; version: number}
  | {action: 'media'; id: string; name: string}
  | {action: 'dismiss'; id: string}
  | {action: 'answers'; answers: Record<string, string>}
  | {action: 'note'; note: NoteTarget & {text: string}; image?: string}
  | {action: 'remove'; id: string};
