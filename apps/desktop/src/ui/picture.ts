import { pictureOf, rules } from '@hardpvp/shared';
import { t } from '@hardpvp/ui';

const MB = 1_000_000;
/** Wide enough for the largest profile on a large screen. */
const WIDEST = 1600;

/** Makes what somebody picked ready to send. Still pictures become WebP. Moving ones go as they are, if they may move. */
export async function pictureToSend(file: File, mayMove: boolean): Promise<Blob> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const known = pictureOf(bytes);
  if (known?.moving && mayMove) {
    if (bytes.length > rules.movingBannerMb * MB) throw new Error(t('A moving picture can have up to {n} MB.', { n: rules.movingBannerMb }));
    return new Blob([bytes], { type: `image/${known.type}` });
  }
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) throw new Error(t('That picture cannot be used. Try a PNG, JPG, WebP or GIF.'));
  const scale = Math.min(1, WIDEST / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  for (const quality of [0.9, 0.75, 0.55, 0.35]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
    if (blob?.type === 'image/webp' && blob.size <= rules.bannerMb * MB) return blob;
  }
  throw new Error(t('That picture is too large. Try a smaller one.'));
}
