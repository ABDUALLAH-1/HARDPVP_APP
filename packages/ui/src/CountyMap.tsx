import { COUNTY, MAP_LEVELS, MAP_TILE_PX, type CountyMap as County, type MapArena, type MapSpots, type PlaceKind, type Point } from '@hardpvp/shared';
import { Maximize, Minus, Plus } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { Avatar } from './bits.tsx';
import { mark, t } from './texts.ts';

interface View extends Point {
  /** Pixels on the screen for one reported unit. */
  scale: number;
}
interface Size {
  width: number;
  height: number;
}
/** Safe Zones are green, whatever colors the Zones have. */
export const SAFE = '#38d17a';
/** The part of the pictures that is land, which the map opens on. */
const LAND = { x: 2450, z: 2230, width: 3900, height: 4350 };
const CLOSEST = 8;
/** From which scale a kind of place has room for its name. */
const SHOWN_FROM: Record<PlaceKind, number> = { area: 0, building: 0.3, postal: 0.3, number: 1.3, atm: 0.8 };
const CAN_HIDE = ['places', 'postal', 'arenas', 'zones', 'marks'] as const;
type Layer = (typeof CAN_HIDE)[number];
const LAYER: Record<Layer, string> = { places: mark('Places'), postal: mark('Postal codes'), arenas: mark('Fighting areas'), zones: mark('Safe Zones'), marks: mark('Zones') };

interface Canvas {
  size: Size;
  scale: number;
  /** Where a point of the county is on the screen, from the corner of the map. */
  place: (point: Point) => { left: number; top: number };
  /** The point of the county under the mouse. */
  pointAt: (event: { clientX: number; clientY: number }) => Point;
}
const CanvasContext = createContext<Canvas | null>(null);
function useCanvas(): Canvas {
  const canvas = useContext(CanvasContext);
  if (!canvas) throw new Error('This belongs on the map');
  return canvas;
}

const between = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const isIn = ({ left, top }: { left: number; top: number }, { width, height }: Size, room = 60) =>
  left > -room && top > -room && left < width + room && top < height + room;

/**
 * The county, to drag and zoom. Everything on it is given in the units ER:LC reports.
 * `follow` keeps a point in the middle until somebody drags the map. `onPick` hears where somebody clicked.
 */
export function CountyMap({ county, spots, live, follow, start, onPick, onUnfollow, children, tall = 'clamp(20rem, 62vh, 46rem)' }: {
  county: County;
  spots?: MapSpots | null;
  /** What to write on an Arena that is in use, by its id. */
  live?: Record<string, string>;
  follow?: Point | null;
  start?: Point & { across: number };
  onPick?: (point: Point) => void;
  onUnfollow?: () => void;
  children?: ReactNode;
  tall?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const [view, setView] = useState<View | null>(null);
  const [hidden, setHidden] = useState<readonly Layer[]>([]);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);

  useLayoutEffect(() => {
    const watcher = new ResizeObserver(([entry]) => setSize({ width: entry!.contentRect.width, height: entry!.contentRect.height }));
    watcher.observe(box.current!);
    return () => watcher.disconnect();
  }, []);

  const smallest = size.width ? Math.min(size.width / LAND.width, size.height / LAND.height) : 0;
  const whole = useCallback((): View => ({ x: LAND.x, z: LAND.z, scale: smallest }), [smallest]);
  const shown: View = view ?? (start && size.width ? { x: start.x, z: start.z, scale: Math.min(size.width, size.height) / start.across } : whole());
  const { x, z, scale } = follow ? { ...shown, x: follow.x, z: follow.z } : shown;
  const latest = useRef({ x, z, scale });
  latest.current = { x, z, scale };

  const go = useCallback(
    (next: View) =>
      setView({
        x: between(next.x, COUNTY.x, COUNTY.x + COUNTY.size),
        z: between(next.z, COUNTY.z, COUNTY.z + COUNTY.size),
        scale: between(next.scale, smallest * 0.8, CLOSEST),
      }),
    [smallest],
  );
  /** The point under the mouse stays under it. */
  const zoom = useCallback(
    (by: number, at?: { clientX: number; clientY: number }) => {
      const now = latest.current;
      const edge = box.current!.getBoundingClientRect();
      const [dx, dy] = at ? [at.clientX - edge.left - edge.width / 2, at.clientY - edge.top - edge.height / 2] : [0, 0];
      const next = between(now.scale * by, smallest * 0.8, CLOSEST);
      go({ x: now.x + dx / now.scale - dx / next, z: now.z + dy / now.scale - dy / next, scale: next });
    },
    [go, smallest],
  );
  useEffect(() => {
    const element = box.current!;
    // React listens passively, and then the page would scroll along.
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      zoom(Math.exp(-between(event.deltaY, -240, 240) / 420), event);
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [zoom]);

  const canvas = useMemo<Canvas>(
    () => ({
      size,
      scale,
      place: (point) => ({ left: (point.x - x) * scale + size.width / 2, top: (point.z - z) * scale + size.height / 2 }),
      pointAt: ({ clientX, clientY }) => {
        const edge = box.current!.getBoundingClientRect();
        return { x: x + (clientX - edge.left - edge.width / 2) / scale, z: z + (clientY - edge.top - edge.height / 2) / scale };
      },
    }),
    [size, scale, x, z],
  );

  const down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (fingers.current.size === 0) moved.current = 0;
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
  };
  const move = (event: PointerEvent) => {
    const before = fingers.current.get(event.pointerId);
    if (!before) return;
    const [dx, dy] = [event.clientX - before.x, event.clientY - before.y];
    moved.current += Math.abs(dx) + Math.abs(dy);
    if (moved.current < 5) return;
    const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1];
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (follow) onUnfollow?.();
    if (other) {
      const apart = (p: { x: number; y: number }) => Math.max(20, Math.hypot(p.x - other.x, p.y - other.y));
      return zoom(apart({ x: event.clientX, y: event.clientY }) / apart(before), { clientX: (event.clientX + other.x) / 2, clientY: (event.clientY + other.y) / 2 });
    }
    const now = latest.current;
    go({ x: now.x - dx / now.scale, z: now.z - dy / now.scale, scale: now.scale });
  };
  const up = (event: PointerEvent) => {
    if (!fingers.current.delete(event.pointerId)) return;
    if (event.type === 'pointerup' && moved.current < 5 && fingers.current.size === 0) onPick?.(canvas.pointAt(event));
  };
  const step = (dx: number, dz: number) => {
    onUnfollow?.();
    go({ x: x + (dx * 80) / scale, z: z + (dz * 80) / scale, scale });
  };
  const KEYS: Record<string, () => void> = {
    ArrowLeft: () => step(-1, 0),
    ArrowRight: () => step(1, 0),
    ArrowUp: () => step(0, -1),
    ArrowDown: () => step(0, 1),
    '+': () => zoom(1.4),
    '=': () => zoom(1.4),
    '-': () => zoom(1 / 1.4),
  };

  return (
    <div className="county" dir="ltr" style={{ height: tall }}>
      <div
        ref={box}
        className={`county-view ${onPick ? 'picks' : ''}`}
        role="application"
        tabIndex={0}
        aria-label={t('Map of the county')}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget || !KEYS[event.key]) return;
          event.preventDefault();
          KEYS[event.key]!();
        }}
      >
        {size.width > 0 && (
          <CanvasContext value={canvas}>
            <Tiles base={county.tiles} />
            {spots && <Spots spots={spots} hidden={hidden} live={live} />}
            <Names county={county} hidden={hidden} spots={spots} />
            {children}
          </CanvasContext>
        )}
      </div>
      <div className="county-tools">
        <button type="button" aria-label={t('Closer')} onClick={() => zoom(1.6)}>
          <Plus size="1.1rem" />
        </button>
        <button type="button" aria-label={t('Farther')} onClick={() => zoom(1 / 1.6)}>
          <Minus size="1.1rem" />
        </button>
        <button
          type="button"
          aria-label={t('The whole county')}
          onClick={() => {
            onUnfollow?.();
            setView(whole());
          }}
        >
          <Maximize size="1rem" />
        </button>
      </div>
      <div className="county-layers">
        {CAN_HIDE.filter((layer) => layer === 'places' || layer === 'postal' || spots?.[layer].length).map((layer) => (
          <button
            type="button"
            key={layer}
            aria-pressed={!hidden.includes(layer)}
            onClick={() => setHidden((old) => (old.includes(layer) ? old.filter((one) => one !== layer) : [...old, layer]))}
          >
            {t(LAYER[layer])}
          </button>
        ))}
      </div>
    </div>
  );
}

function Tiles({ base }: { base: string }) {
  const { size, scale, place } = useCanvas();
  /** Reported units along one side of a picture. The deepest level has 30 of them across the whole square. */
  const across = (level: number) => (COUNTY.size / 30) * 2 ** (MAP_LEVELS.length - 1 - level);
  const sharp = MAP_LEVELS.findIndex((_, level) => (MAP_TILE_PX / across(level)) * 1.25 >= scale * (window.devicePixelRatio || 1));
  const level = sharp < 0 ? MAP_LEVELS.length - 1 : sharp;
  const pictures = (at: number) => {
    const units = across(at);
    const count = MAP_LEVELS[at]!;
    const corner = place(COUNTY);
    const first = (from: number) => between(Math.floor(-from / (units * scale)), 0, count);
    const last = (from: number, room: number) => between(Math.ceil((room - from) / (units * scale)), 0, count);
    const list: ReactNode[] = [];
    for (let row = first(corner.top); row < last(corner.top, size.height); row++) {
      for (let column = first(corner.left); column < last(corner.left, size.width); column++) {
        // Whole pixels, or thin lines show between the pictures.
        const left = Math.round(corner.left + column * units * scale);
        const top = Math.round(corner.top + row * units * scale);
        const width = Math.round(corner.left + (column + 1) * units * scale) - left;
        const height = Math.round(corner.top + (row + 1) * units * scale) - top;
        list.push(<Tile key={`${at}/${column}_${row}`} src={`${base}${at}/${column}_${row}.webp`} style={{ left, top, width, height }} />);
      }
    }
    return list;
  };
  return (
    <>
      {/* The coarse picture stays below, so nothing goes black while the sharp ones load. */}
      {level > 1 && pictures(1)}
      {pictures(level)}
    </>
  );
}

function Tile({ src, style }: { src: string; style: CSSProperties }) {
  const [state, setState] = useState<'loading' | 'there' | 'none'>('loading');
  if (state === 'none') return null;
  return <img src={src} alt="" draggable={false} decoding="async" style={{ ...style, opacity: state === 'there' ? 1 : 0 }} onLoad={() => setState('there')} onError={() => setState('none')} />;
}

function Names({ county, hidden, spots }: { county: County; hidden: readonly Layer[]; spots?: MapSpots | null }) {
  const { size, scale, place } = useCanvas();
  /** What is written already. A name that would run into another one waits until somebody comes closer. */
  const taken: { left: number; top: number; half: number }[] = [];
  const width = (name: string) => name.length * 4.3 + 4;
  if (spots && !hidden.includes('arenas')) {
    for (const a of spots.arenas) {
      const { left } = place(a);
      taken.push({ left, top: above(a, scale, place) - 14, half: width(a.name) + 8 });
    }
  }
  if (spots && !hidden.includes('zones')) for (const z of spots.zones) for (const area of z.areas) taken.push({ ...place(middle(area)), half: width(z.name) });
  if (spots && !hidden.includes('marks')) for (const m of spots.marks) taken.push({ ...place(middle(m.points)), half: width(m.name) });
  // The places come sorted by how much they matter.
  return county.places.map(({ kind, name, ...point }, i) => {
    if (scale < SHOWN_FROM[kind] || hidden.includes(kind === 'postal' || kind === 'number' ? 'postal' : 'places')) return null;
    const at = place(point);
    if (!isIn(at, size)) return null;
    const half = width(name);
    if (taken.some((other) => Math.abs(other.top - at.top) < 17 && Math.abs(other.left - at.left) < other.half + half)) return null;
    taken.push({ ...at, half });
    return (
      <span className={`county-name ${kind}`} key={i} style={at}>
        {name}
      </span>
    );
  });
}

function Spots({ spots, hidden, live = {} }: { spots: MapSpots; hidden: readonly Layer[]; live?: Record<string, string> }) {
  const { size, scale, place } = useCanvas();
  const line = (points: Point[]) => points.map((p) => Object.values(place(p)).join()).join(' ');
  return (
    <>
      <svg className="county-shapes" width={size.width} height={size.height}>
        {!hidden.includes('zones') &&
          spots.zones.flatMap((z) => z.areas.map((area, i) => <polygon key={`${z.id} ${i}`} points={line(area)} style={{ fill: SAFE, stroke: SAFE, opacity: z.on ? 1 : 0.4 }} />))}
        {!hidden.includes('marks') &&
          spots.marks.filter((m) => m.points.length > 2).map((m) => <polygon key={m.id} points={line(m.points)} style={{ fill: m.color, stroke: m.color }} />)}
        {!hidden.includes('arenas') &&
          spots.arenas.map((a) => {
            const { left, top } = place(a);
            const className = live[a.id] ? 'live' : a.enabled ? '' : 'off';
            return a.boundary ? (
              <polygon key={a.id} className={`edge ${className}`} points={line(a.boundary)} />
            ) : (
              <circle key={a.id} className={className} cx={left} cy={top} r={a.radius * scale} />
            );
          })}
      </svg>
      {!hidden.includes('zones') &&
        spots.zones.flatMap((z) =>
          z.areas.map((area, i) => (
            <span className="county-mark" key={`${z.id} ${i}`} style={{ ...place(middle(area)), '--mark': SAFE } as CSSProperties}>
              <bdi>{z.name}</bdi>
            </span>
          )),
        )}
      {!hidden.includes('marks') &&
        spots.marks.map((m) => (
          <span className="county-mark" key={m.id} style={{ ...place(middle(m.points)), '--mark': m.color } as CSSProperties}>
            {m.points.length === 1 && <i />}
            <bdi>{m.name}</bdi>
          </span>
        ))}
      {!hidden.includes('arenas') &&
        spots.arenas.map((a) => (
          // Above the circle, because the players are inside it.
          <span className={`county-arena ${live[a.id] ? 'live' : ''}`} key={a.id} style={{ left: place(a).left, top: above(a, scale, place) - 4 }}>
            <bdi>{a.name}</bdi>
            {live[a.id] && <b className="num">{live[a.id]}</b>}
          </span>
        ))}
      {spots.hub && (
        <span className="county-mark" style={{ ...place(spots.hub), '--mark': '#fff' } as CSSProperties}>
          <i />
          {t('Hub')}
        </span>
      )}
    </>
  );
}
/** Where the upper end of an Arena is on the screen. */
const above = (a: MapArena, scale: number, place: Canvas['place']): number =>
  a.boundary ? Math.min(...a.boundary.map((p) => place(p).top)) : place(a).top - a.radius * scale;
const middle = (points: Point[]): Point => ({
  x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
  z: points.reduce((sum, p) => sum + p.z, 0) / points.length,
});

/** A player on the map. */
export function PlayerDot({ at, name, src, tone = '', picked, onOpen }: { at: Point; name: string; src: string; tone?: string; picked?: boolean; onOpen: () => void }) {
  const { place, size, scale } = useCanvas();
  const spot = place(at);
  if (!isIn(spot, size)) return null;
  return (
    <button
      type="button"
      className={`county-player ${tone}`}
      style={spot}
      aria-pressed={!!picked}
      aria-label={t('Open {name}', { name })}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={onOpen}
    >
      <Avatar src={src} name={name} size="1.7rem" />
      {(picked || scale > 0.6) && <bdi>{name}</bdi>}
    </button>
  );
}

/** Something that can be moved by dragging it. */
export function Pin({ at, label, color, onMove }: { at: Point; label: string; color?: string; onMove: (point: Point) => void }) {
  const { place, pointAt } = useCanvas();
  const [held, setHeld] = useState(false);
  return (
    <button
      type="button"
      className="county-pin"
      style={{ ...place(at), '--mark': color ?? 'var(--ice)' } as CSSProperties}
      aria-label={t('Move {name}', { name: label })}
      onPointerDown={(event) => {
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
        setHeld(true);
      }}
      onPointerMove={(event) => held && onMove(pointAt(event))}
      onPointerUp={() => setHeld(false)}
      onPointerCancel={() => setHeld(false)}
    >
      <bdi>{label}</bdi>
    </button>
  );
}

/** Lines and areas that are not saved yet. */
export function Outline({ points, radius, color = 'var(--ice)' }: { points: Point[]; radius?: number; color?: string }) {
  const { size, scale, place } = useCanvas();
  if (points.length === 0) return null;
  const { left, top } = place(points[0]!);
  return (
    <svg className="county-shapes" width={size.width} height={size.height}>
      {radius ? (
        <circle cx={left} cy={top} r={radius * scale} style={{ stroke: color }} />
      ) : (
        <polygon points={points.map((p) => Object.values(place(p)).join()).join(' ')} style={{ stroke: color, fill: color }} />
      )}
    </svg>
  );
}
