// mirrors tools/reel/props.py build_render_props()
export type Effect = 'none' | 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'glitch';
export type Transition = 'cut' | 'fade' | 'slide' | 'push' | 'cube' | 'wipe' | 'flip' | 'clockWipe';
export type CaptionChunk = {text: string; start: number; end: number; times?: number[]};
export type MediaItem = {src: string; playbackRate?: number; type: 'video' | 'image'; from: number; start: number; duration: number; effect: Effect;
  aspect?: number; frame?: MediaFrame; fit?: 'cover'; focus?: [number, number]}; // aspect = width/height from library/media-index.json; frame overrides look.mediaFrame
export type MediaFrame = 'full' | 'card';
// Placement: 'full' = the component lays itself out on the whole frame; top/center/bottom = preset bands;
// 'free' = `box` (percent of the frame: x/y = top-left corner, w/h = size).
export type MotionPosition = 'full' | 'top' | 'center' | 'bottom' | 'free';
export type MotionBackdrop = 'none' | 'scrim';
export type Box = {x: number; y: number; w: number; h: number};
export type AnimType = 'none' | 'fade' | 'slide-up' | 'slide-down' | 'slide-left' | 'slide-right' | 'pop' | 'zoom' | 'wipe' | 'blur';
export type Anim = {type: AnimType; duration: number};
// Keyframes: t = seconds from the layer start; x/y = offset in percent of the frame; values are eased in between.
export type Keyframe = {t: number; x?: number; y?: number; scale?: number; rotate?: number; opacity?: number};
export type MotionItem = {
  component: string; props: Record<string, unknown>; start: number; duration: number;
  position: MotionPosition; box: Box | null; backdrop: MotionBackdrop;
  scale: number; rotate: number; opacity: number;
  enter: Anim; exit: Anim; keyframes: Keyframe[];
  colors: Partial<Brand['colors']> | null;
};
export type Overlay = {text: string; position: 'top' | 'center' | 'bottom'};
export type Scene = {
  id: string; start: number; duration: number;
  voice: {src: string; duration: number} | null;
  captions: CaptionChunk[]; highlight: string[]; punch?: string[]; overlay: Overlay | null;
  media: MediaItem[]; motion: MotionItem[]; transition: Transition;
  mediaTransition?: Transition; // between clips inside the scene
  leak?: boolean; // light leak over the start of the scene
  layout?: 'collage'; // story template: all media items shown at once as tilted cards
  bg?: 'light' | 'dark'; // story template: flat text-card background (default dark)
};
export type Brand = {name: string; logo: string | null; colors: {primary: string; accent: string; text: string; background: string; accent2?: string; surface?: string}};
export type FullBrand = Omit<Brand, 'colors'> & {colors: Required<Brand['colors']>};
export const BRAND_COLOR_DEFAULTS = {accent2: '#E11D2E', surface: '#FFFFFF'};
export type SafeFractions = {top: number; bottom: number; left: number; right: number};
export type MediaMeta = {
  type: 'video' | 'image'; width: number; height: number; author?: string; license?: string; sourceUrl?: string;
  sourceId?: string; quoteRects?: [number, number, number, number][]; // source shot (license 'Quotation'): fractions of the image
};
export type CaptionStyle = {font: string; size: number; color: string; highlightColor: string; box?: boolean; hide?: boolean; safe?: boolean};
export type Music = {src: string; beats?:number[]; offsetFrames?:number; bpm?:number|null; beatConfidence?:number; beatUsable?:boolean; volume: number; duckTo: number; fadeOut: number; drops?: [number, number, number][]};
export type Cta = {title: string; logoSize?: number; phone?: string; fanpage?: string; address?: string; duration: number};
export type SoundOwner = {kind:'scene'|'cut'|'media'|'motion'|'sound'|'cta'; scene?:string; index?:number};
export type SoundCue = {owner: SoundOwner; base: number; hit: number};
export type RenderProps = {
  sfxCues?: SoundCue[];
  template: string; fps: number; width: number; height: number;
  brand: Brand; captions: CaptionStyle; music: Music | null;
  scenes: Scene[]; cta: Cta | null; totalSeconds: number;
  look?: {grain: number; scanlines: number; logo: boolean; mediaFrame?: MediaFrame; vignette?: number; grade?: boolean; progress?: boolean; style?: 'paper' | 'clean'}; // story template: film grain / scan lines (0..1), logo on/off
  transitionSeconds?: number; // crossfade/slide length for scene and clip transitions
  sfx?: {src: string; start: number; volume: number; until?: number}[]; // sound effects; start is absolute seconds
  overlays?: MotionItem[]; // video-wide motion track; start is absolute (seconds from the beginning)
  platform?: string;
  safe?: SafeFractions;
  captionBand?: number;
  mediaMeta?: Record<string, MediaMeta>;
  audit?: boolean;
  videoStyle?: string; // id in studio/src/styles (storyboard.videoStyle); absent = DEFAULT_STYLE
};
