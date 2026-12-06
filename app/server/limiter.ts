const PEAK_DBFS = -1.5; // platform spec is <= -1 dBTP; alimiter works on sample peaks, so keep 0.5 dB margin
/** ffmpeg args: video stream copied, audio through a peak limiter (integrated loudness unchanged). Shared with tools/render.mjs. */
export const limiterArgs = (src: string, dst: string): string[] => [
  '-v', 'error', '-y', '-i', src, '-map', '0', '-c:v', 'copy',
  '-af', `alimiter=limit=${(10 ** (PEAK_DBFS / 20)).toFixed(3)}:level=disabled:attack=1:release=50`,
  '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', dst,
];
