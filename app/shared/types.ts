import type {RenderProps} from '../../studio/src/types.ts';
import type {BrandPage} from './pages.ts';
export type {RenderProps};

export type Json = Record<string, unknown>;
export type Effect = 'none' | 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'glitch';
export type TransitionName = 'cut' | 'fade' | 'slide' | 'push' | 'cube' | 'wipe' | 'flip' | 'clockWipe' | 'mix'; // mix is resolved per scene by props.py
export type SoundSettings = {sfx?: string | null; sfxMix?: {volume?: number; offset?: number; hit?: number}};
export type SoundSpec = SoundSettings & {sfx:string; start?:number; at?: WordRef};
export type MediaSpec = SoundSettings & {src: string; playbackRate?: number; from?: number; duration?: number; effect?: Effect};
export type MotionPosition = 'full' | 'top' | 'center' | 'bottom' | 'free';
export type MotionBackdrop = 'auto' | 'scrim' | 'none';
export type AnimName = 'none' | 'fade' | 'slide-up' | 'slide-down' | 'slide-left' | 'slide-right' | 'pop' | 'zoom' | 'wipe' | 'blur';
export type AnimSpec = AnimName | {type: AnimName; duration?: number};
export type BoxSpec = {x: number; y: number; w: number; h: number};
export type KeyframeSpec = {t: number; x?: number; y?: number; scale?: number; rotate?: number; opacity?: number};
export type WordRef = string | {word: string; occurrence?: number; offset?: number};
/** Video-track time: seconds, a scene (optionally a spoken word in it), or "video" (end only). */
export type TrackTime = number | 'video' | {scene: string; at?: WordRef; offset?: number; edge?: 'start' | 'end'};
export type MotionSpec = SoundSettings & {
  component: string; props?: Json;
  start?: number | TrackTime; duration?: number; end?: TrackTime;   // end: video track only
  at?: WordRef; until?: WordRef;                                     // scene layers: start/end on a spoken word
  position?: MotionPosition; box?: BoxSpec; backdrop?: MotionBackdrop; scale?: number; rotate?: number; opacity?: number;
  enter?: AnimSpec; exit?: AnimSpec; keyframes?: KeyframeSpec[]; colors?: Partial<Record<'primary' | 'accent' | 'text' | 'background' | 'accent2' | 'surface', string>>;
};
export type SceneSpec = SoundSettings & {
  sounds?: SoundSpec[]; cutSound?: SoundSettings;
  id: string; say?: string; caption?: string; duration?: number; voice?: string; tts?: Json;
  highlight?: string[]; bg?: 'light' | 'dark'; overlay?: {text: string; position: 'top' | 'center' | 'bottom'} | null;
  media?: MediaSpec[]; motion?: MotionSpec[]; transition?: TransitionName; mediaTransition?: TransitionName; pauseAfter?: number;
};
export type CtaSpec = SoundSettings & {title?: string; logoSize?: number; phone?: string; fanpage?: string; address?: string; duration?: number};
export type Storyboard = {
  pageLogo?: string;
  schemaVersion?: number;   // missing = 1 (tools/reel/validate.py migrate)
  template?: string; brand?: string; voice?: string; tts?: Json;
  videoStyle?: string;   // id from studio/src/styles/styles.json; missing = the studio's default style
  music?: {file: string; syncBeats?:boolean; offset?:number; volume?: number; duckTo?:number} | null; targetSeconds?: number;
  captions?: Json; video?: Json; scenes: SceneSpec[]; cta?: CtaSpec | null;
  motion?: MotionSpec[];   // video-wide motion track
  musicDrop?: {start: Json; end: Json; to?: number}[];   // music level drops, anchored like the motion track
  sfx?: {volume?: number} | null;   // null = all SFX off
};
/** Result of the Python storyboard validator (worker cmd "validate"); errors reject a save, warnings are shown. */
export type ValidationResult = {errors: string[]; warnings: string[]};
export type Versioned<T> = {data: T; mtime: number};           // mtime = Math.floor(stat.mtimeMs)
export type Timings = {
  scenes: Record<string, {duration: number; pauseAfter?: number; voice?: string; ref?: string; tts?: Json; cacheKey?: string}>;
  totalSeconds: number;
};
export type ProjectStatus = 'rendering' | 'approved' | 'draft' | 'new' | 'deleting';
export type VersionInfo = {
  name: string;            // "reel-v3"
  n: number;               // 3
  file: string;            // "projects/<slug>/reel-v3.mp4" (URL path without leading slash)
  bytes: number; mtime: number;
  kind: 'draft' | 'final' | null;   // from project.json renders; null = rendered outside the app
  hasSnapshot: boolean; approved: boolean; published: PublishInfo | null;
};
export type PublishInfo = {name: string; state: 'uploading' | 'done' | 'failed'; error?: string; at: string};
export type RenderTiming = {startedAt: number; endedAt: number; bundleMs: number; renderMs: number}; // epoch ms / durations
export type ProjectMeta = {approved: string | null; renders: Record<string, {kind: 'draft' | 'final'; at: string} & Partial<RenderTiming>>;
  published?: Record<string, PublishInfo>; deleting?: {uploads: string[]; state: 'uploading' | 'failed'; error?: string}};
export type VideoSize = {width: number; height: number};
export type ProjectSummary = {
  slug: string; status: ProjectStatus; approved: string | null; latest: VersionInfo | null;
  sceneCount: number; totalSeconds: number | null; mtime: number;
  size: VideoSize; firstCaption: string; voice: string | null; deleting: ProjectMeta['deleting'] | null;
};
export type ProjectDetail = {
  slug: string; storyboard: Versioned<Storyboard>; timings: Timings | null;
  renderProps: RenderProps | null; stale: string[]; versions: VersionInfo[];
  meta: ProjectMeta; status: ProjectStatus; size: VideoSize;
};
export type PreviewResult = {ok: boolean; errors: string[]; stale: string[]; renderProps: RenderProps | null};
export type LibraryEntry = {
  type: 'video' | 'image'; duration: number | null; width: number; height: number;
  orientation: 'portrait' | 'landscape' | 'square'; description: string; tags: string[];
  goodRanges: [number, number | null][];
};
export type LibraryIndex = Record<string, LibraryEntry>;
export type LibraryResponse = Versioned<LibraryIndex> & {usage: Record<string, string[]>}; // name -> ["<slug> · <sceneId>"]
export type MusicFile = {name: string; bytes: number};
export type TryVariant = {file: string; ref: string; tts: Json; seconds: number};
export type Tries = {voice: string; text: string; variants: Record<string, TryVariant>};
export type SystemStats = {
  cpu: number; ioWait: number | null; ram: {usedMiB: number; totalMiB: number};
  gpu: {percent: number; usedMiB: number; totalMiB: number; name: string; encoder: number | null; decoder: number | null} | null;
};
export type VoiceInfo = {name: string; ref: string; refs: string[]; isDefault: boolean; seconds: number | null};
export type BrandFile = {name: string; logo: string | null; colors: {primary: string; accent: string; text: string; background: string; accent2?: string; surface?: string}; cta?: {title?: string; logoSize?: number; phone?: string; fanpage?: string; address?: string}; captions?: Json; pages?: BrandPage[]};
export type BrandSummary = {id: string; brand: BrandFile; isDefault: boolean; mtime: number}; // mtime of brands/<id>/brand.json, used as baseMtime
export type Config = Json & {
  defaults: {voice: string; template: string; brand: string; chatAccess?: AccessMode};
  tts: Json & {speed: number; pauseAfter: number}; voices: Record<string, Json & {ref: string}>;
  video: {fps: number; width: number; height: number};
  music: {volume: number; duckTo: number; fadeOut: number};
  captions: {font: string; size: number; color: string; highlightColor: string; maxWords: number};
  sync: {remote: string};
  templates?: Record<string, Json>;
  transition?: {scene: TransitionName; media: TransitionName; duration: number};
  sfx?: {volume: number; minGap: number; scene: string | null; cta: string | null; cut: string | null; media: string | null; motion: Record<string, string | null>; hold?: string[]};
};
export type JobKind = 'voice' | 'render' | 'ingest' | 'try' | 'approve' | 'voice-add' | 'publish' | 'delete-project' | 'drive-delete' | 'sync';
export type JobState = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
export type Job = {
  id: string; kind: JobKind; lane: 'gpu' | 'render' | 'io'; project: string | null; label: string;
  ref: string | null; // what the job acts on: render version for publish/drive-delete, 'push'|'pull' for sync
  state: JobState; progress: number | null; step: string; startedAt: number | null; endedAt: number | null;
  etaSeconds: number | null; log: string[]; result: Json | null; error: string | null; cancellable: boolean;
};
/** GET /projects/:slug/drive — xuat-ban/ on Drive checked against project.json `published` records. */
export type DriveStatus = {
  checkedAt: number; error: string | null;
  versions: Record<string, 'ok' | 'missing' | 'mismatch'>; // only versions whose published.state === 'done'
  orphans: {version: string; name: string; at: string; onDrive: boolean}[]; // published done, local mp4 gone
};
export type SyncFolder = 'library' | 'music' | 'sfx' | 'reference';
/** GET /sync/status — rclone check of each media folder against Drive. */
export type SyncStatus = {
  checkedAt: number; error: string | null; lastPush: number | null; lastPull: number | null;
  folders: {name: SyncFolder; localOnly: number; driveOnly: number; differ: number; same: number}[];
};
export type WorkerStatus = {state: 'starting' | 'idle' | 'loading' | 'ready' | 'error'; device: 'cuda' | 'cpu' | null; error: string | null};
export type QuotaWindow = {used: number | null; resetsAt: number | null};
export type ChatQuota = {fiveHour: QuotaWindow | null; week: QuotaWindow | null; fetchedAt: number; stale?: boolean};
export type LimitInfo = {status: string; resetsAt: number | null; utilization: number | null; type: string | null}; // resetsAt = epoch seconds
export type AccessMode = 'read' | 'workspace' | 'full' | 'research'; // research: set only by the server for a research turn
/** A research turn's request, taken from an assistant's studio block; returnAccess is the access of the follow-up turn. */
export type ResearchRequest = {topic: string; questions: string[]; urls: string[]; files: string[]; returnAccess: 'workspace' | 'full'};
export type ChatQuestion = {id: string; text: string; options?: string[]; multiple?: boolean};
export type ChatAnswer = {allow?: boolean; answers?: Record<string, string[]>};
export type AgentActivity = {
  state: 'starting' | 'running' | 'done' | 'error' | 'stopped' | 'unknown';
  role?: string;
  model?: string;
  action?: string;
};
export type AgentLog = {
  role?: string;
  model?: string;
  actions: {name:string; label?:string; at?:string; state:'sent'|'done'|'error'}[];
  outcome?: 'done'|'stopped'|'error';
};
export type ChatEvent =
  | {kind: 'request'; id: string; title: string; detail?: string; questions?: ChatQuestion[]}
  | {kind: 'resolved'; id: string; answer: ChatAnswer}
  | {kind: 'plan'; steps: {text: string; status: 'pending' | 'running' | 'done'}[]}
  | {kind: 'usage'; input?: number; output?: number; cached?: number; context?: number; window?: number; model?: string}
  | {kind: 'output'; id: string; text: string}
  | {kind: 'checkpoint'; id: string; files: string[]; slug?: string}
  | {kind: 'notice'; text: string}
  | {kind: 'user'; text: string; account: string; at: number; images?: string[]; followup?: boolean; requestId?:string; slug?:string; overview?:boolean} // images: stored names (chat images route)
  | {kind: 'delta'; text: string}
  | {kind: 'text'; text: string}
  | {kind: 'tool'; agent?: AgentActivity; name: string; summary: string; id?: string; detail?: string; status?: 'running' | 'done' | 'error'; output?: string; durationMs?: number}
  | {kind: 'done'; costUsd: number | null; durationMs: number | null}
  | {kind: 'error'; message: string; limit?: {account: string; resetsAt: number | null}};
export type Engine = 'claude' | 'codex';
export type ChatAccount = {name: string; engine: Engine; limit: LimitInfo | null};
/** Models a chat may pick per engine, each with the efforts it supports. No model/effort on a turn = the CLI's own default. */
export type ChatModelOption = {value: string; efforts: string[]};
export type ChatModels = Record<Engine, ChatModelOption[]>;
// ChatMeta.slug owns the conversation. A message and its run retain the selected variant.
export type ChatMessage = {text:string; images:string[]; account:string; model?:string; effort?:string; access?:AccessMode; slug:string|null; overview?:boolean; screen:string; requestId?:string; research?:ResearchRequest};
export type QueuedMessage = ChatMessage & {id:string};
export type ChatRun = {access:AccessMode; account:string; id:string; slug:string|null; projectRoot?:string; overview?:boolean; since:number; interactive:boolean};
export type ChatMeta = {access?:AccessMode; pinned?:boolean; archived?:boolean; queue?:QueuedMessage[]; parent?:string;id: string; title: string; engine: Engine; account: string; model?: string; effort?: string; slug: string | null; started: boolean; threadId: string | null; createdAt: number; updatedAt: number};
export type ChatDetail = {chat: ChatMeta; events: ChatEvent[]; live?: {draft:string; output:Record<string,string>}};
export type ServerEvent =
  | {type: 'changed'; path: string}             // posix path relative to repo root, e.g. "projects/_smoke/storyboard.json"
  | {type: 'job'; job: Job}
  | {type: 'worker'; status: WorkerStatus}
  | {type: 'chat'; chatId: string; event: ChatEvent; index?: number}
  | {type: 'chatBusy'; chatId: string | null; runs?:ChatRun[]; live?:Record<string,NonNullable<ChatDetail["live"]>>}
  | {type:'chatChanged'; chatId:string};
export type ApiError = {error: string; details?: unknown};
/** GET /api/samples: effects gallery clips from samples/index.json plus how many projects use each. */
export type SampleItem = {group: 'transition' | 'anim' | 'motion' | 'kit' | 'scene'; name: string; title: string; description: string; file: string; uses: number};
export type SamplesResponse = {items: SampleItem[]; missing?: true};

/** projects/<slug>/script.json (contract: docs/superpowers/specs/2026-12-11-script-gate-and-playbooks-design.md). */
export type ScriptStatus = 'brief' | 'directions' | 'writing' | 'review' | 'approved';
export type ScriptDirection = {id: string; framework: string; title?: string; hook: string; premise: string; why?: string};
export type ScriptBeat = {id: string; role: string; section?: string | null; text: string; onScreen?: string; visual?: string; idea?: string};
export type ScriptFile = {
  version: 1; status: ScriptStatus; kind?: 'ad' | 'intro' | 'knowledge'; form?: 'short' | 'long'; derivedFrom?: string | null;
  brief?: {audience?: string; need?: string; promise?: string; proof?: string[]; action?: string; targetSeconds?: number; format?: string};
  directions?: ScriptDirection[]; chosen?: string | null; framework?: string | null; throughline?: string; beats?: ScriptBeat[];
  review?: {by: string; fixed: number; hash: string}; approved?: {at: string; by: 'app' | 'cli'; hash: string};
  sourcing?: ScriptSourcing;
};
/** A factual line's source: a quote checked against the saved text of library/sources/<source>/ (not in the approval hash). */
export type ScriptClaim = {id: string; source: string; quote: string; text: string; where?: string | null; beats: string[]};
export type ScriptSourcing = {sources?: string[]; claims?: ScriptClaim[]; labels?: Record<string, 'advice' | 'bridge'>};
/** One entry of library/sources-index.json as the script view shows it. */
/** Missing title, publisher or retrieved date arrive as ""; url is null for a file source. */
export type SourceInfo = {title: string; url: string | null; publisher: string; kind: 'web' | 'pdf' | 'image' | 'text'; retrieved: string; addedBy: 'creator' | 'assistant'};
export type ScriptFinding = {rule: string; beat: string | null; message: string};
export type ScriptCheck = {errors: ScriptFinding[]; warnings: ScriptFinding[]; estimate: {beats: Record<string, number>; total: number}; hash: string; approved: boolean};
/** GET /api/projects/:slug/script. script null + broken null = the project has no script.json. */
export type ScriptPayload = {
  script: ScriptFile | null; check: ScriptCheck | null; rev: string | null; broken: string | null;
  titles: {roles: Record<string, string>; frameworks: Record<string, string>};
  /** Every known source id the script names (sourcing.sources or a claim); unknown ids are left out. */
  sources: Record<string, SourceInfo>;
};

export type WorkflowTask = {
  id?: string; title: string; why?: string; note?: string; beat?: string; scene?: string;
  state: 'pending' | 'doing' | 'done' | 'blocked'; by?: Engine;
};
export type WorkflowStage = {
  title: string; status: string; completed: boolean; summary: string; tasks: WorkflowTask[];
  issues: {level: 'errors' | 'warnings'; message: string; beat?: string; relatedBeat?: string; scene?: string}[];
};
export type VideoWorkflow = {canProduce: boolean; current: number; stages: WorkflowStage[]; revision: string};
