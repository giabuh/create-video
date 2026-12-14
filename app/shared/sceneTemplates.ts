/** Scene template library as the app sees it (GET /api/scene-templates). Design facts come from
 *  studio/src/scenes/<Id>/meta.json, creator state from scene-library.json; tools/scenes.py is the only writer. */
export type SceneStatus = 'pending' | 'accepted' | 'rejected';
export type SceneNeed = 'footage' | 'image' | 'none';
export type SceneFormat = 'doc' | 'ngang';
export type SceneLayout = {id: string; title: string};
/** One preview clip: samples/<file>, rendered for one layout in one video style. */
export type ScenePreview = {layout: string; style: string; file: string};
export type SceneTemplate = {
  id: string; title: string; ideaTypes: string[]; useWhen: string; avoidWhen: string; needs: SceneNeed[]; formats: SceneFormat[];
  seconds: [number, number]; layouts: SceneLayout[];
  status: SceneStatus; origin: string; reason: string; at: string;
  previews: ScenePreview[];
  /** slug of the project that used it most recently */
  lastUsed: string | null;
  usedBy: string[];
};
export type VideoStyleInfo = {id: string; title: string; description: string; defaultFor: ('ad' | 'knowledge')[]};
export type IdeaType = {id: string; title: string; hint: string};
export type SceneTemplatesResponse = {templates: SceneTemplate[]; styles: VideoStyleInfo[]; ideaTypes: IdeaType[]};
export type SceneTemplatePendingCount = {pending: number};
export type SceneAction = 'accept' | 'reject' | 'restore';
export type RecipeLikes = {liked: string[]};
