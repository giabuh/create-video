// Shared by the upload route and the composer. Images keep their existing endpoint and limit.
export const mediaTypes: Readonly<Record<string, string>> = {
  '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.m4v': 'video/mp4',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4',
  '.flac': 'audio/flac', '.aac': 'audio/aac', '.pdf': 'application/pdf',
};
export const MAX_MEDIA_BYTES = 50 * 1024 * 1024;
