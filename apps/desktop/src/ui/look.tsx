import { cosmetic, type ProfileBanner as Banner } from '@hardpvp/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePreferences } from '../preferences.ts';

/** A Profile Banner that fills its box. Nothing when an uploaded picture does not load. */
export function BannerPicture({ banner }: { banner: Banner }) {
  if ('url' in banner) return <Uploaded key={banner.url} {...banner} />;
  const made = cosmetic(banner.id)?.picture;
  if (made) return <Uploaded key={made} url={made} moving={false} />;
  return (
    <span className={`picture look-${banner.id}`} aria-hidden>
      <i />
      <i />
      <i />
    </span>
  );
}

function Uploaded({ url, moving }: { url: string; moving: boolean }) {
  const { light } = usePreferences();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [broken, setBroken] = useState(false);
  const still = moving && light;
  useEffect(() => {
    if (!still) return;
    // Styles cannot hold a moving picture, so its first frame is painted instead.
    const image = new Image();
    image.onload = () => {
      const target = canvas.current;
      if (!target) return;
      target.width = image.naturalWidth;
      target.height = image.naturalHeight;
      target.getContext('2d')?.drawImage(image, 0, 0);
    };
    image.onerror = () => setBroken(true);
    image.src = url;
    return () => void (image.onload = image.onerror = null);
  }, [still, url]);
  if (broken) return null;
  return (
    <span className="picture" aria-hidden>
      {still ? <canvas ref={canvas} /> : <img src={url} alt="" draggable={false} onError={() => setBroken(true)} />}
    </span>
  );
}

/** The top of a profile, on its Profile Banner when there is one. */
export function Cover({ banner, children }: { banner: Banner | null; children: ReactNode }) {
  return (
    <div className={`cover ${banner ? 'on' : ''}`}>
      {banner && <BannerPicture banner={banner} />}
      {children}
    </div>
  );
}
