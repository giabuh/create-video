import {memo, useState} from 'react';
import {Film} from 'lucide-react';
import type {SceneSpec} from '../../../shared/types.ts';
import s from './SceneThumb.module.css';

const IMAGE = /\.(jpe?g|png|webp|gif|avif)$/i;
const url = (src: string) => `/library/${src.split('/').map(encodeURIComponent).join('/')}`;

export const Thumb = memo(function Thumb({scene, bg}: {scene: SceneSpec; bg: string | undefined}): React.JSX.Element {
  const src = scene.media?.[0]?.src ?? scene.motion
    ?.map(layer => layer.props?.src)
    .find((file): file is string => typeof file === 'string' && (IMAGE.test(file) || /\.(mp4|mov|webm|m4v|mkv)$/i.test(file)));
  const [broken, setBroken] = useState<string | null>(null);
  if (src && broken !== src) {
    const onError = () => setBroken(src);
    const thumb = url(`thumbs/${src.replace(/\.[^./]+$/, '')}.jpg`);
    if (IMAGE.test(src)) return (
      <img key={src} className={s.thumb} src={thumb} alt="" loading="lazy" decoding="async" onError={({currentTarget: img}) => {
        // Media imported before thumbnail generation can still use the original.
        if (img.getAttribute('src') === thumb) img.src = url(src);
        else onError();
      }} />
    );
    return (
      <span className={`${s.thumb} ${s.sheet}`}>
        <img src={thumb} alt="" loading="lazy" decoding="async" onError={onError}
          onLoad={({currentTarget: img}) => {
            // Ingest writes a 3×2 contact sheet. Crop to one tile at its original aspect ratio.
            img.style.setProperty('--tile-ratio', String((img.naturalWidth / 3) / (img.naturalHeight / 2)));
          }} />
      </span>
    );
  }
  return <span className={`${s.thumb} ${s.swatch}`} style={{background: bg}}><Film size={18} aria-hidden /></span>;
});
