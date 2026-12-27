import { MODES, distance, toPoint, type Arena, type ArenaInput, type Position } from '@hardpvp/shared';
import { MapPin, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Action, Empty, Quiet } from '../bits.tsx';
import { CheckList, Choice, NumberBox, TextBox, Toggle } from '../controls.tsx';
import { facts, t } from '../texts.ts';
import { useStaff, useView } from './host.ts';

const blank: ArenaInput = { name: '', imageUrl: '', modes: [...MODES], enabled: true, spawns: [[], []], radius: 200 };

export function Maps() {
  const { act, can } = useStaff();
  const list = useView<{ arenas: Arena[] }>('arenas');
  const [editing, setEditing] = useState<{ id: string | null; arena: ArenaInput } | null>(null);
  if (editing) {
    return (
      <Editor
        key={editing.id ?? 'new'}
        start={editing}
        onDone={() => {
          setEditing(null);
          list.reload();
        }}
      />
    );
  }
  const arenas = list.data?.arenas ?? [];
  const missing = (a: Arena) => a.spawns.some((s) => s.length === 0);
  return (
    <div className="stack" style={{ gap: '1.6rem' }}>
      <HubSpot />
      <section className="stack">
        <div className="row between wrap">
          <h2>{t('Maps')}</h2>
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
                  {missing({ id, ...arena }) && <span className="alarm">{t('start positions missing')}</span>}
                </span>
              </span>
              {can('saveArena') && <Quiet onClick={() => setEditing({ id, arena })}>{t('Edit')}</Quiet>}
              {can('deleteArena') && <Quiet danger bare aria-label={t('Delete {name}', { name: arena.name })} onClick={() => void act('deleteArena', { id }, t('{name} deleted', { name: arena.name })).then(list.reload)}>
                <Trash2 size="1.15rem" />
              </Quiet>}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function HubSpot() {
  const { data, act, can, host } = useStaff();
  const hub = data.settings.hub;
  return (
    <section className="row between wrap">
      <div>
        <h2>{t('Hub')}</h2>
        <p className="soft">{hub ? t('Players return here after a match.') : t('Not set. Players stay where they are after a match.')}</p>
      </div>
      {can('saveArena') && (
        <Quiet disabled={!host.robloxId} onClick={() => void act('setHub', { robloxId: host.robloxId }, t('Hub saved'))}>
          <MapPin size="1.1rem" /> {t('Use where I am standing')}
        </Quiet>
      )}
    </section>
  );
}

function Editor({ start, onDone }: { start: { id: string | null; arena: ArenaInput }; onDone: () => void }) {
  const { act, data, host } = useStaff();
  const [arena, setArena] = useState(start.arena);
  const [who, setWho] = useState(host.robloxId ?? '');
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
  const capture = async (team: 0 | 1, index: number) => {
    try {
      const { position } = await host.see<{ position: Position }>('capture', { robloxId: who });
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
        <TextBox label={t('Picture link')} dir="ltr" placeholder="https://" value={arena.imageUrl} onChange={(imageUrl) => change({ imageUrl })} />
        <CheckList label={t('Modes')} options={MODES} value={arena.modes} onChange={(modes) => change({ modes })} />
        <NumberBox
          label={t('Size of the fighting area')}
          hint={t('Farther than this from the middle counts as leaving.')}
          min={20}
          max={2000}
          value={arena.radius}
          onChange={(radius) => change({ radius })}
        />
      </div>
      <Toggle label={t('Players can get this map')} on={arena.enabled} onChange={(enabled) => change({ enabled })} />
      <section className="stack">
        <div className="row between wrap">
          <div>
            <h2>{t('Start positions')}</h2>
            <p className="soft">{t('Stand on the spot in the game, wait about five seconds, then save it. The first spot of each team matters most.')}</p>
          </div>
          <Choice
            label={t('Take the position of')}
            options={data.players.map((p) => ({ value: p.robloxId, label: p.robloxName }))}
            value={who}
            onChange={setWho}
          />
        </div>
        <div className="staff">
          {([0, 1] as const).map((team) => (
            <div className="stack" key={team} style={{ gap: '.5rem' }}>
              <strong>{t('Team {n}', { n: team + 1 })}</strong>
              {[...arena.spawns[team], null].slice(0, 3).map((spot, index) => (
                <Spot
                  key={index}
                  value={spot}
                  mapSize={mapSize}
                  onCapture={() => void capture(team, index)}
                  onChange={(value) => setSpawn(team, index, value)}
                />
              ))}
            </div>
          ))}
        </div>
        {widest > arena.radius * 1.6 && <p className="alarm">{t('The start positions are farther apart than the fighting area. Make it larger or check the positions.')}</p>}
      </section>
      <div className="row">
        <Action
          disabled={arena.name.trim().length < 2 || arena.modes.length === 0}
          onClick={() => void act('saveArena', { id: start.id, arena }, t('Map saved')).then((ok) => ok && onDone())}
        >
          {t('Save map')}
        </Action>
        <Quiet onClick={onDone}>{t('Cancel')}</Quiet>
      </div>
    </div>
  );
}

function Spot({ value, mapSize, onCapture, onChange }: { value: Position | null; mapSize: number; onCapture: () => void; onChange: (value: Position | null) => void }) {
  if (!value) {
    return (
      <Quiet onClick={onCapture}>
        <MapPin size="1.1rem" /> {t('Save where they stand')}
      </Quiet>
    );
  }
  const point = toPoint(value, mapSize);
  const high = value.kind === 'world';
  return (
    <div className="slot" style={{ flexWrap: 'wrap' }}>
      <span className="grow num">
        <bdi>
          {Math.round(point.x)}, {Math.round(point.z)}
        </bdi>{' '}
        <span className="faint">{high ? t('at height {height}', { height: value.y }) : t('on the ground')}</span>
      </span>
      {high ? (
        <NumberBox style={{ width: '9rem' }} name={t('Height')} value={value.y} onChange={(y) => onChange({ ...value, y })} />
      ) : (
        <Quiet bare onClick={() => onChange({ kind: 'world', x: Math.round(point.x * 10) / 10, y: 10, z: Math.round(point.z * 10) / 10 })}>
          {t('Set height')}
        </Quiet>
      )}
      {high && (
        <Quiet bare onClick={() => onChange({ kind: 'map', x: point.x / mapSize + 0.5, y: point.z / mapSize + 0.5 })}>
          {t('On the ground')}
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
