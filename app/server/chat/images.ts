import {randomUUID} from 'node:crypto';
import {lstat, mkdir} from 'node:fs/promises';
import path from 'node:path';
import {mediaTypes} from '../../src/shell/ChatMediaTypes.ts';
import {chatDir} from './store.ts';

export const MAX_IMAGES = 4;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const IMAGE_TYPES: Readonly<Record<string, string>> = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif'};
const extensions = [...Object.keys(IMAGE_TYPES), ...Object.keys(mediaTypes)].map(ext => ext.slice(1));
export const IMAGE_NAME_RE = new RegExp(`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](${extensions.join('|')})$`);

export const imageDir = (chatId: string): string => path.join(chatDir(), 'images', chatId);
export const imagePath = (chatId: string, name: string): string => path.join(imageDir(chatId), name);
export const newImageName = (ext: string): string => `${randomUUID()}${ext}`;

export async function localImageDir(chatId: string, create = false): Promise<boolean> {
  if (!/^[a-f0-9-]{36}$/.test(chatId)) return false;
  for (const dir of [path.join(chatDir(), 'images'), imageDir(chatId)]) {
    if (create) await mkdir(dir).catch(e => { if (e.code !== 'EEXIST') throw e; });
    if (!(await lstat(dir).catch(() => null))?.isDirectory()) return false;
  }
  return true;
}

export async function imageExists(chatId: string, name: string): Promise<boolean> {
  if (!IMAGE_NAME_RE.test(name) || !await localImageDir(chatId)) return false;
  try { return (await lstat(imagePath(chatId, name))).isFile(); } catch { return false; }
}

/** The prompt the CLI gets: the user's text, then the absolute paths of the attachments. */
export function promptWithImages(text: string, paths: string[]): string {
  if (!paths.length) return text;
  const label = paths.every(p => IMAGE_TYPES[path.extname(p)]) ? 'Attached images (open each file to look at it)' : 'Attached files';
  const block = `${label}:\n${paths.map(p => `- ${p}`).join('\n')}`;
  return text ? `${text}\n\n${block}` : block;
}
