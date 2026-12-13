/** Page IDs stay stable across renames. Omitted phone and logo inherit brand defaults. */
export type BrandPage = {
  id: string;
  name: string;
  audience?: string;
  phone?: string;
  logo?: string;
  style?: string;
};
