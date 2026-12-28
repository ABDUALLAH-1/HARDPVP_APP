import { PICTURE_SHAPES, type PictureShape } from '@hardpvp/shared';
import { ImageUp } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Action, Quiet } from '../bits.tsx';
import { Dialog, Slide } from '../controls.tsx';
import { t } from '../texts.ts';
import { useStaff } from './host.ts';

/** What the backend takes in one piece, as bytes before they become text. */
const MOST = 700_000;

/** A picture an owner uploads, cut to the shape it is shown in. */
export function PictureBox({ label, shape, value, onChange }: { label: string; shape: PictureShape; value: string; onChange: (url: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const { host } = useStaff();
  const [picked, setPicked] = useState<ImageBitmap | null>(null);
  const [width, height] = PICTURE_SHAPES[shape];
  const open = async (file: File) => {
    const image = await createImageBitmap(file).catch(() => null);
    if (image) setPicked(image);
    else host.notify('bad', t('That picture cannot be used. Try a PNG, JPG or WebP.'));
  };
  return (
    <div className="stack" style={{ gap: '.4rem', alignContent: 'start' }}>
      <span>{label}</span>
      <button
        type="button"
        className="picture-box"
        style={{ aspectRatio: `${width} / ${height}`, width: shape === 'panel' ? '8rem' : '100%', backgroundImage: value ? `url("${value}")` : undefined }}
        onClick={() => input.current?.click()}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          const file = event.dataTransfer.files[0];
          if (file) void open(file);
        }}
      >
        <span>
          <ImageUp size="1.1rem" aria-hidden /> {value ? t('Change picture') : t('Upload a picture')}
        </span>
      </button>
      <input
        ref={input}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void open(file);
        }}
      />
      {picked && (
        <Crop
          image={picked}
          shape={shape}
          onClose={() => setPicked(null)}
          onDone={(url) => {
            onChange(url);
            setPicked(null);
          }}
        />
      )}
    </div>
  );
}

/** Drag the picture behind the frame and zoom, until the right part shows. */
function Crop({ image, shape, onDone, onClose }: { image: ImageBitmap; shape: PictureShape; onDone: (url: string) => void; onClose: () => void }) {
  const { host } = useStaff();
  const [width, height] = PICTURE_SHAPES[shape];
  const canvas = useRef<HTMLCanvasElement>(null);
  /** The middle of what shows, as a share of the picture, and how much closer than the whole picture. */
  const [view, setView] = useState({ x: 0.5, y: 0.5, zoom: 1 });
  const [busy, setBusy] = useState(false);
  const from = useRef<{ x: number; y: number } | null>(null);
  const cover = Math.max(width / image.width, height / image.height);
  const move = (x: number, y: number, zoom: number) => {
    const scale = cover * zoom;
    const [halfX, halfY] = [width / image.width / scale / 2, height / image.height / scale / 2];
    const keep = (n: number, half: number) => Math.min(1 - half, Math.max(half, n));
    setView({ x: keep(x, halfX), y: keep(y, halfY), zoom });
  };
  useEffect(() => {
    const scale = cover * view.zoom;
    const pen = canvas.current?.getContext('2d');
    if (!pen) return;
    pen.imageSmoothingQuality = 'high';
    pen.clearRect(0, 0, width, height);
    pen.drawImage(image, width / 2 - view.x * image.width * scale, height / 2 - view.y * image.height * scale, image.width * scale, image.height * scale);
  }, [image, view, cover, width, height]);
  const drag = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!from.current) return;
    const shown = width / event.currentTarget.getBoundingClientRect().width / (cover * view.zoom);
    move(view.x - ((event.clientX - from.current.x) * shown) / image.width, view.y - ((event.clientY - from.current.y) * shown) / image.height, view.zoom);
    from.current = { x: event.clientX, y: event.clientY };
  };
  const nudge = (dx: number, dy: number) => move(view.x + (dx * 0.02) / view.zoom, view.y + (dy * 0.02) / view.zoom, view.zoom);
  const KEYS: Record<string, () => void> = {
    ArrowLeft: () => nudge(-1, 0),
    ArrowRight: () => nudge(1, 0),
    ArrowUp: () => nudge(0, -1),
    ArrowDown: () => nudge(0, 1),
  };
  const save = async () => {
    setBusy(true);
    try {
      const { url } = await host.run<{ url: string }>('uploadPicture', { shape, data: await packed(canvas.current!) });
      onDone(url);
    } catch (failure) {
      host.notify('bad', (failure as Error).message);
      setBusy(false);
    }
  };
  return (
    <Dialog title={t('Choose what shows')} onClose={onClose}>
      <div className="stack">
        <canvas
          ref={canvas}
          width={width}
          height={height}
          className="crop"
          style={{ aspectRatio: `${width} / ${height}`, ...(shape === 'panel' ? { width: 'min(100%, 18rem)', justifySelf: 'center' } : {}) }}
          role="img"
          aria-label={t('Drag the picture to move it')}
          tabIndex={0}
          onKeyDown={(event) => {
            if (!KEYS[event.key]) return;
            event.preventDefault();
            KEYS[event.key]!();
          }}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            from.current = { x: event.clientX, y: event.clientY };
          }}
          onPointerMove={drag}
          onPointerUp={() => (from.current = null)}
          onPointerCancel={() => (from.current = null)}
        />
        <p className="soft">{t('Drag the picture to move it')}</p>
        <Slide name={t('Zoom')} min={1} max={4} step={0.02} value={view.zoom} text={(n) => `${Math.round(n * 100)}%`} onChange={(zoom) => move(view.x, view.y, zoom)} />
        <div className="row">
          <Action disabled={busy} onClick={() => void save()}>
            {busy ? t('One moment') : t('Use this picture')}
          </Action>
          <Quiet onClick={onClose}>{t('Cancel')}</Quiet>
        </div>
      </div>
    </Dialog>
  );
}

async function packed(canvas: HTMLCanvasElement): Promise<string> {
  for (const quality of [0.9, 0.75, 0.55, 0.35]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
    // Safari writes a PNG instead, which the backend does not take.
    if (blob && blob.type !== 'image/webp') throw new Error(t('This browser cannot do that. Use Chrome, Edge or the app.'));
    if (blob && blob.size <= MOST) {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let text = '';
      for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return btoa(text);
    }
  }
  throw new Error(t('That picture is too large. Try a smaller one.'));
}
