export type SourceChange = {path: string; before: string | null; after: string | null};
export type Checkpoint = {id: string; slug: string; changes: SourceChange[]};
export type RestoreResult = {backupId: string; files: string[]};
