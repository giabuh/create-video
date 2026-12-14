import type {ScriptDirection} from './types.ts';
import type {BrandPage} from './pages.ts';

export const variantSkill = 'variant';
export const variantCommand = new RegExp('^/' + variantSkill + '(?:\\s+|$)', 'i');

export const modes = {quick: 'Nhanh', creative: 'Sáng tạo', fresh: 'Hoàn toàn mới'};
export type VariantMode = keyof typeof modes;
export type Variant = {slug: string; name: string; pageIds: string[]; mode?: VariantMode; source?: string};
export type Publication = {slug: string; pageId: string; pageName: string; version: string; date: string; url?: string};
export type VariantRecord = {brand: string; revision: number; variants: Variant[]; posts: Publication[]};
export type VariantView = Variant & {
  status: string;
  hook: string;
  versions: string[];
  voice?: string;
  music?: string;
  sameAsExport?: boolean;
  directions: string[];
  proposals?: ScriptDirection[];
  visuals?: string[];
  sourceRevision?: string;
  missingScript?: boolean;
};
export type VariantGroup = Omit<VariantRecord, 'variants'> & {root: string; pages: BrandPage[]; variants: VariantView[]};
