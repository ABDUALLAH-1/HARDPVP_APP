import {
  MODES,
  centre,
  distance,
  teleportTarget,
  toMapPosition,
  toPoint,
  spawnsOutside,
  toWorldPosition,
  TOWN_HEIGHT,
  type Arena,
  type ArenaInput,
  type MapMark,
  type MapMarkInput,
  type Point,
  type Position,
  type SafeZone,
  type SafeZoneInput,
} from '@hardpvp/shared';
import { Crosshair, Footprints, MapPin, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Action, Copy, Empty, Quiet, Tabs } from '../bits.tsx';
import { CountyMap, Outline, Pin, SAFE } from '../CountyMap.tsx';
import { CheckList, Choice, NumberBox, TextBox, Toggle } from '../controls.tsx';
import { facts, t } from '../texts.ts';
import { useStaff, useView } from './host.ts';
import { postalAt, useCounty } from './LiveMap.tsx';
import { PictureBox } from './Picture.tsx';

const blank: ArenaInput = { name: '', imageUrl: '', modes: [...MODES], enabled: true, spawns: [[], []], radius: 200, boundary: null, apart: false, switchEvery: 1 };
/** The Players of one Team in the largest Mode an Arena takes. */
const largestTeam = (arena: ArenaInput) => Math.max(1, ...arena.modes.map((mode) => Number(mode[0])));

export function Maps() {
  const { act, can, data } = useStaff();
  const map = useCounty();
  const [spot, setSpot] = useState<Point | null>(null);
  const [marking, setMarking] = useState<{ id: string | null; mark: MapMarkInput } | null>(null);
  const [zone, setZone] = useState<{ id: string | null; zone: SafeZoneInput } | null>(null);
  const list = useView('arenas');
  const sides = useView('arenaSides');
  const [editing, setEditing] = useState<{ id: string | null; arena: ArenaInput } | null>(null);
  if (editing) {
    return (
      <Editor
        key={editing.id ?? 'new'}
        start={editing}
        onDone={() => {
          setEditing(null);
          list.reload();
          map.reload();
        }}
      />
    );
  }
  if (marking) {
    return (
      <MarkEditor
        start={marking}
        onDone={() => {
          setMarking(null);
          map.reload();
        }}
      />
    );
  }
  if (zone) {
    return (
      <ZoneEditor
        start={zone}
        onDone={() => {
          setZone(null);
          map.reload();
        }}
      />
    );
  }
  const arenas = list.data?.arenas ?? [];
  const missing = (a: Arena) => a.spawns.some((s) => s.length === 0);
  return (
    <div className="stack" style={{ gap: '1.6rem' }}>
      <section className="stack">
        {map.county ? (
          <CountyMap county={map.county} spots={map.spots} onPick={setSpot}>
            {spot && <Pin at={spot} label={t('Here')} onMove={setSpot} />}
          </CountyMap>
        ) : (
          map.error && <p className="alarm">{map.error}</p>
        )}
        {spot && map.county ? (
          <Numbers
            at={spot}
            postal={postalAt(map.county.places, spot)}
            mapSize={data.settings.mapSize}
            onHub={() => void act('setHub', { position: toMapPosition(spot, data.settings.mapSize)! }, t('Hub saved')).then(map.reload)}
            onMark={() => setMarking({ id: null, mark: { ...blankMark, points: [spot] } })}
          />
        ) : (
          <p className="soft">{t('Click anywhere on the map for its numbers.')}</p>
        )}
      </section>
      <HubSpot onSaved={map.reload} />
      <section className="stack">
        <div className="row between wrap">
          <div>
            <h2>{t('Safe Zones')}</h2>
            <p className="soft">{t('Nobody may kill there. The overlay tells players when they walk in, and a kill there brings what the Game server page says.')}</p>
          </div>
          {can('saveZone') && <Quiet onClick={() => setZone({ id: null, zone: { name: '', on: true, areas: [] } })}>{t('Draw a Safe Zone')}</Quiet>}
        </div>
        <div className="list">
          {map.spots?.zones.map(({ id, ...one }: SafeZone) => (
            <div className="row" key={id} style={{ padding: '.55rem 0' }}>
              <strong className="grow">
                <bdi>{one.name}</bdi> {!one.on && <span className="soft">{t('switched off')}</span>}
              </strong>
              {can('saveZone') && <Quiet onClick={() => setZone({ id, zone: one })}>{t('Edit')}</Quiet>}
              {can('saveZone') && (
                <Quiet danger bare aria-label={t('Delete {name}', { name: one.name })} onClick={() => void act('deleteZone', { id }, t('{name} deleted', { name: one.name })).then(map.reload)}>
                  <Trash2 size="1.15rem" />
                </Quiet>
              )}
            </div>
          ))}
        </div>
      </section>
      {can('owner') && (
        <section className="stack">
          <div className="row between wrap">
            <div>
              <h2>{t('Zones')}</h2>
              <p className="soft">{t('Points and areas you draw for the staff. Players do not see them.')}</p>
            </div>
            <Quiet onClick={() => setMarking({ id: null, mark: blankMark })}>{t('Draw a zone')}</Quiet>
          </div>
          <div className="list">
            {map.spots?.marks.map(({ id, ...one }: MapMark) => (
              <div className="row" key={id} style={{ padding: '.55rem 0' }}>
                <i style={{ width: '1rem', height: '1rem', background: one.color, flex: 'none' }} />
                <strong className="grow">
                  <bdi>{one.name}</bdi>
                </strong>
                <Quiet onClick={() => setMarking({ id, mark: one })}>{t('Edit')}</Quiet>
                <Quiet
                  danger
                  bare
                  aria-label={t('Delete {name}', { name: one.name })}
                  onClick={() => void act('deleteMark', { id }, t('{name} deleted', { name: one.name })).then(map.reload)}
                >
                  <Trash2 size="1.15rem" />
                </Quiet>
              </div>
            ))}
          </div>
        </section>
      )}
      <section className="stack">
        <div className="row between wrap">
          <h2>{t('Fighting areas')}</h2>
          {can('saveArena') && <Quiet onClick={() => setEditing({ id: null, arena: blank })}>{t('Add a map')}</Quiet>}
        </div>
        {list.data && arenas.length === 0 && (
          <Empty title={t('No maps yet')}>
            <span>{t('Load your layout in the server, then add each fighting area here. Three or more give players something to pick from.')}</span>
          </Empty>
        )}
        <div className="list">
          {arenas.map(({ id, ...arena }) => (
            <div className="row" key={id} style={{ padding: '.65rem 0' }}>
              <span
                style={{ width: '5.4rem', height: '3rem', background: `#1b1b1b center / cover ${arena.imageUrl ? `url("${arena.imageUrl}")` : ''}`, flex: 'none' }}
              />
              <span className="grow">
                <strong>{arena.name}</strong>
                <span className="soft" style={{ display: 'block' }}>
                  {facts(...arena.modes, !arena.enabled && t('switched off'))}{' '}
                  {missing({ id, ...arena }) && <span className="alarm">{t('start positions missing')}</span>}{' '}
                  {spawnsOutside(arena, data.settings.mapSize).length > 0 && <span className="alarm">{t('a start position is outside the area')}</span>}
                </span>
                <Sides rounds={sides.data?.sides[id]} />
              </span>
              {can('saveArena') && <Quiet onClick={() => setEditing({ id, arena })}>{t('Edit')}</Quiet>}
              {can('saveArena') && (
                <Quiet bare onClick={() => setEditing({ id: null, arena: { ...arena, name: `${arena.name.slice(0, 38)} 2`, enabled: false } })}>
                  {t('Duplicate')}
                </Quiet>
              )}
              {can('deleteArena') && <Quiet danger bare aria-label={t('Delete {name}', { name: arena.name })} onClick={() => void act('deleteArena', { id }, t('{name} deleted', { name: arena.name })).then(() => (list.reload(), map.reload()))}>
                <Trash2 size="1.15rem" />
              </Quiet>}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/** Which side wins more Rounds. An uneven Arena is worth another look. */
function Sides({ rounds }: { rounds: [number, number] | undefined }) {
  const all = rounds ? rounds[0] + rounds[1] : 0;
  if (!rounds || all === 0) return null;
  const first = Math.round((rounds[0] / all) * 100);
  return (
    <span className={`num ${all >= 30 && Math.abs(first - 50) > 10 ? 'alarm' : 'faint'}`} style={{ display: 'block' }}>
      {t('Rounds won: side 1 {one}%, side 2 {two}%, of {n}', { one: first, two: 100 - first, n: all })}
    </span>
  );
}

const blankMark: MapMarkInput = { name: '', color: '#ffc83d', points: [] };
const COLORS = ['#ffc83d', '#ff5a5a', '#5de0e6', '#7ddc6f', '#c48cff', '#ffffff'];

/** What a point is called in ER:LC, in the forms staff need. */
function Numbers({ at, postal, mapSize, onHub, onMark }: { at: Point; postal: string | null; mapSize: number; onHub: () => void; onMark: () => void }) {
  const { can } = useStaff();
  const position = toMapPosition(at, mapSize);
  return (
    <div className="row wrap">
      <span className="copies">
        <Copy label={t('Position')} value={`${Math.round(at.x)}, ${Math.round(at.z)}`} />
        {position && <Copy label={t('Teleport')} value={`:tpc me ${teleportTarget(position)}`} />}
        {postal && <Copy label={t('Postal code')} value={postal} />}
      </span>
      {position && can('saveArena') && <Quiet onClick={onHub}>{t('Put the hub here')}</Quiet>}
      {can('owner') && <Quiet onClick={onMark}>{t('Draw a zone from here')}</Quiet>}
    </div>
  );
}

/** One point is a place with a name, three or more are the corners of an area. */
function MarkEditor({ start, onDone }: { start: { id: string | null; mark: MapMarkInput }; onDone: () => void }) {
  const { act } = useStaff();
  const { county, spots } = useCounty();
  const [mark, setMark] = useState(start.mark);
  const change = (part: Partial<MapMarkInput>) => setMark((old) => ({ ...old, ...part }));
  const others = spots && { ...spots, marks: spots.marks.filter(({ id }) => id !== start.id) };
  return (
    <div className="stack">
      <p className="soft">{t('Click the corners of the area one after the other, or click once for a single point. Drag a corner to move it.')}</p>
      {county && (
        <CountyMap county={county} spots={others} onPick={(point) => mark.points.length < 40 && change({ points: [...mark.points, point] })}>
          <Outline points={mark.points} color={mark.color} />
          {mark.points.map((point, i) => (
            <Pin key={i} at={point} label={String(i + 1)} color={mark.color} onMove={(to) => change({ points: mark.points.map((old, n) => (n === i ? to : old)) })} />
          ))}
        </CountyMap>
      )}
      <div className="fields">
        <TextBox label={t('Name')} value={mark.name} maxLength={40} onChange={(name) => change({ name })} />
        <div className="stack" style={{ gap: '.4rem' }}>
          <span>{t('Color')}</span>
          <span className="deeds-row">
            {COLORS.map((color) => (
              <button
                type="button"
                key={color}
                aria-label={color}
                aria-pressed={mark.color === color}
                onClick={() => change({ color })}
                style={{ width: '2rem', height: '2rem', background: color, boxShadow: mark.color === color ? '0 0 0 2px #000, 0 0 0 4px #fff' : undefined }}
              />
            ))}
          </span>
        </div>
      </div>
      <div className="row wrap">
        <Action
          disabled={!mark.name.trim() || mark.points.length === 0 || mark.points.length === 2}
          onClick={() => void act('saveMark', { id: start.id, mark }, t('Zone saved')).then((ok) => ok && onDone())}
        >
          {t('Save zone')}
        </Action>
        <Quiet disabled={mark.points.length === 0} onClick={() => change({ points: mark.points.slice(0, -1) })}>
          {t('Remove the last point')}
        </Quiet>
        <Quiet onClick={onDone}>{t('Cancel')}</Quiet>
        {mark.points.length === 2 && <span className="soft">{t('An area needs three corners.')}</span>}
      </div>
    </div>
  );
}

/** A Safe Zone can be several places. The last one is the one being drawn. */
function ZoneEditor({ start, onDone }: { start: { id: string | null; zone: SafeZoneInput }; onDone: () => void }) {
  const { act } = useStaff();
  const { county, spots } = useCounty();
  const [{ name, on }, setText] = useState(start.zone);
  const [areas, setAreas] = useState<Point[][]>(start.zone.areas.length > 0 ? start.zone.areas : [[]]);
  const last = areas.at(-1)!;
  const drawn = areas.filter((area) => area.length > 0);
  const others = spots && { ...spots, zones: spots.zones.filter(({ id }) => id !== start.id) };
  return (
    <div className="stack">
      <p className="soft">{t('Click the corners of the area one after the other. Drag a corner to move it.')}</p>
      {county && (
        <CountyMap county={county} spots={others} onPick={(point) => last.length < 40 && setAreas([...areas.slice(0, -1), [...last, point]])}>
          {areas.map((points, a) => (
            <Outline key={a} points={points} color={SAFE} />
          ))}
          {areas.map((points, a) =>
            points.map((point, i) => (
              <Pin
                key={`${a} ${i}`}
                at={point}
                label={String(i + 1)}
                color={SAFE}
                onMove={(to) => setAreas(areas.map((area, n) => (n === a ? area.map((old, m) => (m === i ? to : old)) : area)))}
              />
            )),
          )}
        </CountyMap>
      )}
      <div className="fields">
        <TextBox label={t('Name')} hint={t('Players see it in the overlay.')} value={name} maxLength={40} onChange={(next) => setText((old) => ({ ...old, name: next }))} />
        <Toggle label={t('Switched on')} on={on} onChange={(next) => setText((old) => ({ ...old, on: next }))} />
      </div>
      <div className="row wrap">
        <Action
          disabled={name.trim().length < 2 || drawn.length === 0 || drawn.some((area) => area.length < 3)}
          onClick={() => void act('saveZone', { id: start.id, zone: { name, on, areas: drawn } }, t('Safe Zone saved')).then((ok) => ok && onDone())}
        >
          {t('Save Safe Zone')}
        </Action>
        <Quiet disabled={last.length < 3 || areas.length >= 10} onClick={() => setAreas([...areas, []])}>
          {t('Add another place')}
        </Quiet>
        <Quiet
          disabled={drawn.length === 0}
          onClick={() => setAreas(last.length > 0 ? [...areas.slice(0, -1), last.slice(0, -1)] : areas.length > 1 ? areas.slice(0, -1) : areas)}
        >
          {t('Remove the last point')}
        </Quiet>
        <Quiet onClick={onDone}>{t('Cancel')}</Quiet>
        {drawn.some((area) => area.length < 3) && <span className="soft">{t('An area needs three corners.')}</span>}
      </div>
    </div>
  );
}

function HubSpot({ onSaved }: { onSaved: () => void }) {
  const { data, act, can, host } = useStaff();
  const hub = data.settings.hub;
  return (
    <section className="row between wrap">
      <div>
        <h2>{t('Hub')}</h2>
        <p className="soft">{hub ? t('Players return here after a match.') : t('Not set. Players stay where they are after a match.')}</p>
      </div>
      {can('saveArena') && (
        <Quiet disabled={!host.robloxId} onClick={() => void act('setHub', { robloxId: host.robloxId! }, t('Hub saved')).then(onSaved)}>
          <MapPin size="1.1rem" /> {t('Use where I am standing')}
        </Quiet>
      )}
    </section>
  );
}

function Editor({ start, onDone }: { start: { id: string | null; arena: ArenaInput }; onDone: () => void }) {
  const { act, data, host } = useStaff();
  const [arena, setArena] = useState(start.arena);
  /** The corners of its edge, also while there are too few to save. */
  const [edge, setEdge] = useState(start.arena.boundary ?? []);
  const [drawing, setDrawing] = useState(false);
  const [who, setWho] = useState(host.robloxId ?? '');
  const { county, spots } = useCounty();
  /** The Spawn Slot the next click on the map is for. */
  const [placing, setPlacing] = useState<{ team: 0 | 1; index: number } | null>(null);
  const change = (part: Partial<ArenaInput>) => setArena((a) => ({ ...a, ...part }));
  const { mapSize } = data.settings;
  const points = arena.spawns.flat().map((p) => toPoint(p, mapSize));
  const widest = Math.max(0, ...points.flatMap((a) => points.map((b) => distance(a, b))));
  const setSpawn = (team: 0 | 1, index: number, value: Position | null) =>
    setArena((a) => {
      const spawns = a.spawns.map((s) => [...s]) as ArenaInput['spawns'];
      if (value) spawns[team][index] = value;
      else spawns[team].splice(index, 1);
      return { ...a, spawns };
    });
  /** A picked point has no height. A slot that has one keeps it while it is dragged. */
  const put = (team: 0 | 1, index: number, point: Point) => {
    const old = arena.spawns[team][index];
    const position = old?.kind === 'world' ? toWorldPosition(point, old.y) : toMapPosition(point, mapSize);
    if (position) setSpawn(team, index, position);
    else host.notify('bad', t('That is outside the map'));
  };
  const corners = edge.map((p) => toPoint({ kind: 'map', ...p }, mapSize));
  const corner = (point: Point): { x: number; y: number } | null => {
    const at = toMapPosition(point, mapSize);
    if (at?.kind === 'map') return { x: at.x, y: at.y };
    host.notify('bad', t('That is outside the map'));
    return null;
  };
  const addCorner = (point: Point) => {
    const at = edge.length < 40 && corner(point);
    if (at) setEdge([...edge, at]);
  };
  const teamSize = largestTeam(arena);
  const whole: ArenaInput = { ...arena, boundary: edge.length > 2 ? edge : null };
  const outside = spawnsOutside(whole, mapSize);
  const nextFree = (): typeof placing => {
    for (const index of [0, 1, 2].slice(0, arena.apart ? teamSize : 3)) for (const team of [0, 1] as const) if (arena.spawns[team].length === index) return { team, index };
    return null;
  };
  const target = placing ?? nextFree();
  const middle = centre(points);
  /** The map opens where the Arena was, and does not jump while it is moved. */
  const [toOpen] = useState(middle);
  const capture = async (team: 0 | 1, index: number) => {
    try {
      const { position } = await host.see('capture', { robloxId: who });
      setSpawn(team, index, position);
      host.notify('good', t('Position saved in this form'));
    } catch (failure) {
      host.notify('bad', (failure as Error).message);
    }
  };

  return (
    <div className="stack" style={{ gap: '1.4rem' }}>
      <div className="fields">
        <TextBox label={t('Name')} value={arena.name} maxLength={40} onChange={(name) => change({ name })} />
        <CheckList label={t('Modes')} options={MODES} value={arena.modes} onChange={(modes) => change({ modes })} />
      </div>
      <div className="fields">
        <PictureBox label={t('Picture')} shape="arena" value={arena.imageUrl} onChange={(imageUrl) => change({ imageUrl })} />
        <TextBox label={t('Or a link to a picture')} dir="ltr" placeholder="https://" value={arena.imageUrl} onChange={(imageUrl) => change({ imageUrl })} />
      </div>
      <Toggle label={t('Players can get this map')} on={arena.enabled} onChange={(enabled) => change({ enabled })} />
      <Toggle
        label={t('Every player has a start position of their own')}
        hint={t('Each player is moved alone then, so every round starts later: about 10 seconds in 2v2 and 20 in 3v3.')}
        on={arena.apart}
        onChange={(apart) => change({ apart })}
      />
      <NumberBox
        label={t('Teams switch start positions every how many rounds')}
        hint={t('1 switches after every round. 0 never switches.')}
        value={arena.switchEvery}
        min={0}
        max={15}
        onChange={(switchEvery) => change({ switchEvery: Math.round(switchEvery) })}
      />
      <section className="stack">
        <div className="row between wrap">
          <div>
            <h2>{t('Start positions and the edge')}</h2>
            <p className="soft">{t('Pick them on the map, or stand on the spot in the game, wait about five seconds and save it. Indoors and on bridges stand there, because the map knows no height.')}</p>
          </div>
          <Choice
            label={t('Take the position of')}
            options={data.players.map((p) => ({ value: p.robloxId, label: p.robloxName }))}
            value={who}
            onChange={setWho}
          />
        </div>
        <div className="row wrap">
          <Tabs
            label={t('What a click on the map places')}
            value={drawing ? 'edge' : 'spots'}
            onChange={(what) => setDrawing(what === 'edge')}
            options={[['spots', t('Start positions')], ['edge', t('Edge of the area')]]}
          />
          {drawing && (
            <>
              <Quiet disabled={edge.length === 0} onClick={() => setEdge(edge.slice(0, -1))}>
                {t('Remove the last point')}
              </Quiet>
              <Quiet disabled={edge.length === 0} onClick={() => setEdge([])}>
                {t('Use a circle instead')}
              </Quiet>
              {edge.length > 0 && edge.length < 3 && <span className="soft">{t('An area needs three corners.')}</span>}
            </>
          )}
        </div>
        {drawing && edge.length === 0 && (
          <NumberBox
            style={{ maxWidth: '22rem' }}
            label={t('Size of the circle')}
            hint={t('Used until you draw an edge. Farther than this from the middle counts as leaving.')}
            min={20}
            max={2000}
            value={arena.radius}
            onChange={(radius) => change({ radius })}
          />
        )}
        {county && (
          <>
            <CountyMap
              county={county}
              spots={spots && { ...spots, arenas: spots.arenas.filter(({ id }) => id !== start.id) }}
              start={start.arena.spawns.flat().length > 0 ? { ...toOpen, across: start.arena.radius * 3.2 } : undefined}
              onPick={(point) => {
                if (drawing) return addCorner(point);
                if (!target) return;
                put(target.team, target.index, point);
                setPlacing(null);
              }}
            >
              {corners.length > 0 ? <Outline points={corners} color="var(--ice)" /> : points.length > 0 && <Outline points={[middle]} radius={arena.radius} />}
              {drawing &&
                corners.map((at, i) => (
                  <Pin
                    key={`corner ${i}`}
                    at={at}
                    label={String(i + 1)}
                    onMove={(point) => {
                      const to = corner(point);
                      if (to) setEdge(edge.map((old, n) => (n === i ? to : old)));
                    }}
                  />
                ))}
              {!drawing && ([0, 1] as const).map((team) =>
                arena.spawns[team].map((position, index) => (
                  <Pin
                    key={`${team} ${index}`}
                    at={toPoint(position, mapSize)}
                    label={t('Team {n}', { n: team + 1 }) + (index > 0 ? ` (${index + 1})` : '')}
                    color={team === 0 ? 'var(--ice)' : 'var(--alarm)'}
                    onMove={(point) => put(team, index, point)}
                  />
                )),
              )}
            </CountyMap>
            <p className="soft">
              {drawing
                ? t('Click the corners of the area one after the other. Drag a corner to move it. Whoever leaves the area has a few seconds to come back, then loses the round.')
                : target
                ? t('Click the map to place spot {n} of team {team}. Drag a spot to move it.', { n: target.index + 1, team: target.team + 1 })
                : t('Drag a spot to move it.')}
            </p>
          </>
        )}
        <div className="staff">
          {([0, 1] as const).map((team) => (
            <div className="stack" key={team} style={{ gap: '.5rem' }}>
              <strong>{t('Team {n}', { n: team + 1 })}</strong>
              {[...arena.spawns[team], null].slice(0, 3).map((spot, index) => (
                <Spot
                  key={index}
                  value={spot}
                  name={arena.apart ? t('Player {n}', { n: index + 1 }) : index === 0 ? t('The whole team') : t('Spare {n}', { n: index })}
                  outside={outside.some((o) => o.team === team && o.slot === index)}
                  onTest={
                    who && spot
                      ? () => void act('testSpot', { robloxId: who, position: spot }, t('Moving them there now'))
                      : undefined
                  }
                  mapSize={mapSize}
                  onCapture={() => void capture(team, index)}
                  onPlace={() => setPlacing({ team, index })}
                  onChange={(value) => setSpawn(team, index, value)}
                />
              ))}
            </div>
          ))}
        </div>
        {arena.apart && arena.spawns.some((spots) => spots.length > 0 && spots.length < teamSize) && (
          <p className="alarm">{t('Some players have no start position of their own yet. They start at the first one of their team.')}</p>
        )}
        {outside.length > 0 && <p className="alarm">{t('A start position is outside the area. Whoever starts there loses the round.')}</p>}
        {edge.length === 0 && widest > arena.radius * 1.6 && <p className="alarm">{t('The start positions are farther apart than the fighting area. Make it larger or check the positions.')}</p>}
      </section>
      <div className="row">
        <Action
          disabled={arena.name.trim().length < 2 || arena.modes.length === 0 || edge.length === 1 || edge.length === 2}
          onClick={() => void act('saveArena', { id: start.id, arena: whole }, t('Map saved')).then((ok) => ok && onDone())}
        >
          {t('Save map')}
        </Action>
        <Quiet onClick={onDone}>{t('Cancel')}</Quiet>
      </div>
    </div>
  );
}

function Spot({ value, name, outside, mapSize, onCapture, onPlace, onTest, onChange }: {
  value: Position | null;
  name: string;
  outside: boolean;
  mapSize: number;
  onCapture: () => void;
  onPlace: () => void;
  onTest: (() => void) | undefined;
  onChange: (value: Position | null) => void;
}) {
  if (!value) {
    return (
      <span className="deeds-row">
        <span className="soft">{name}</span>
        <Quiet onClick={onPlace}>
          <Crosshair size="1.1rem" /> {t('Pick on the map')}
        </Quiet>
        <Quiet onClick={onCapture}>
          <MapPin size="1.1rem" /> {t('Save where they stand')}
        </Quiet>
      </span>
    );
  }
  const point = toPoint(value, mapSize);
  const high = value.kind === 'world';
  const ground = toMapPosition(point, mapSize);
  return (
    <div className="slot" style={{ flexWrap: 'wrap' }}>
      <span className="grow num">
        <span className={outside ? 'alarm' : 'soft'} style={{ display: 'block' }}>
          {facts(name, outside && t('outside the area'))}
        </span>
        <bdi>
          {Math.round(point.x)}, {Math.round(point.z)}
        </bdi>{' '}
        <span className="faint">{high ? t('at height {height}', { height: value.y }) : t('on the ground')}</span>
      </span>
      {high ? (
        <NumberBox style={{ width: '9rem' }} name={t('Height')} value={value.y} onChange={(y) => onChange({ ...value, y })} />
      ) : (
        <Quiet bare onClick={() => onChange(toWorldPosition(point, TOWN_HEIGHT))}>
          {t('Set height')}
        </Quiet>
      )}
      {high && ground && (
        <Quiet bare onClick={() => onChange(ground)}>
          {t('On the ground')}
        </Quiet>
      )}
      {onTest && (
        <Quiet bare onClick={onTest}>
          <Footprints size="1.1rem" aria-hidden /> {t('Test')}
        </Quiet>
      )}
      <Quiet bare aria-label={t('Take the position again')} onClick={onCapture}>
        <MapPin size="1.1rem" />
      </Quiet>
      <Quiet bare aria-label={t('Remove this position')} onClick={() => onChange(null)}>
        <Trash2 size="1.1rem" />
      </Quiet>
    </div>
  );
}
