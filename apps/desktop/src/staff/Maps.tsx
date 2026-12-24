import { MODES, distance, toPoint, type Arena, type ArenaInput, type Position } from '@hardpvp/shared';
import { Checkbox, NumberInput, Select, Switch, TextInput } from '@mantine/core';
import { IconMapPin, IconTrash } from '@tabler/icons-react';
import { useState } from 'react';
import { api } from '../net/api.ts';
import { attempt, useApp } from '../state.ts';
import { Action, Empty, Quiet } from '../ui/bits.tsx';
import { useLoad } from '../ui/useLoad.ts';
import type { StaffProps } from './Staff.tsx';

const blank: ArenaInput = { name: '', imageUrl: '', modes: [...MODES], enabled: true, spawns: [[], []], radius: 200 };

export function Maps(props: StaffProps) {
  const list = useLoad('arenas', () => api.get<{ arenas: Arena[] }>('/v1/admin/arenas'));
  const [editing, setEditing] = useState<{ id: string | null; arena: ArenaInput } | null>(null);
  if (editing) {
    return (
      <Editor
        {...props}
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
      <HubSpot {...props} />
      <section className="stack">
        <div className="row between">
          <h2>Maps</h2>
          <Quiet onClick={() => setEditing({ id: null, arena: blank })}>Add a map</Quiet>
        </div>
        {list.data && arenas.length === 0 && (
          <Empty title="No maps yet">
            <span>Load your layout in the server, then add each fighting area here. Three or more give players something to pick from.</span>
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
                  {arena.modes.join(', ')}
                  {!arena.enabled && ', switched off'}
                  {missing({ id, ...arena }) && <span className="alarm">, start positions missing</span>}
                </span>
              </span>
              <Quiet onClick={() => setEditing({ id, arena })}>Edit</Quiet>
              <Quiet danger bare aria-label={`Delete ${arena.name}`} onClick={() => void props.act('deleteArena', { id }, `${arena.name} deleted`).then(list.reload)}>
                <IconTrash size="1.15rem" />
              </Quiet>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function HubSpot({ data, act }: StaffProps) {
  const mine = useApp((s) => s.me?.roblox?.id);
  const hub = data.settings.hub;
  return (
    <section className="row between">
      <div>
        <h2>Hub</h2>
        <p className="soft">{hub ? 'Players return here after a match.' : 'Not set. Players stay where they are after a match.'}</p>
      </div>
      <Quiet disabled={!mine} onClick={() => void act('setHub', { robloxId: mine }, 'Hub saved')}>
        <IconMapPin size="1.1rem" /> Use where I am standing
      </Quiet>
    </section>
  );
}

function Editor({ start, act, data, onDone }: { start: { id: string | null; arena: ArenaInput }; onDone: () => void } & StaffProps) {
  const [arena, setArena] = useState(start.arena);
  const [who, setWho] = useState(useApp.getState().me?.roblox?.id ?? '');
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
    await attempt(
      api.get<{ position: Position }>(`/v1/admin/capture/${who}`).then(({ position }) => setSpawn(team, index, position)),
      'Position saved in this form',
    );
  };

  return (
    <div className="stack" style={{ gap: '1.4rem' }}>
      <div className="fields">
        <TextInput label="Name" value={arena.name} maxLength={40} onChange={(e) => change({ name: e.currentTarget.value })} />
        <TextInput label="Picture link" placeholder="https://" value={arena.imageUrl} onChange={(e) => change({ imageUrl: e.currentTarget.value })} />
        <Checkbox.Group label="Modes" value={arena.modes} onChange={(modes) => change({ modes: modes as ArenaInput['modes'] })}>
          <div className="row" style={{ gap: '1.4rem', marginTop: '.4rem' }}>
            {MODES.map((m) => (
              <Checkbox key={m} value={m} label={m} />
            ))}
          </div>
        </Checkbox.Group>
        <NumberInput
          label="Size of the fighting area"
          description="Farther than this from the middle counts as leaving."
          min={20}
          max={2000}
          value={arena.radius}
          onChange={(v) => change({ radius: Number(v) || 200 })}
        />
      </div>
      <Switch label="Players can get this map" checked={arena.enabled} onChange={(e) => change({ enabled: e.currentTarget.checked })} />
      <section className="stack">
        <div className="row between">
          <div>
            <h2>Start positions</h2>
            <p className="soft">Stand on the spot in the game, wait about five seconds, then save it. The first spot of each team matters most.</p>
          </div>
          <Select
            size="sm"
            label="Take the position of"
            data={data.players.map((p) => ({ value: p.robloxId, label: p.robloxName }))}
            value={who}
            onChange={(v) => setWho(v!)}
          />
        </div>
        <div className="staff">
          {([0, 1] as const).map((team) => (
            <div className="stack" key={team} style={{ gap: '.5rem' }}>
              <strong>Team {team + 1}</strong>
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
        {widest > arena.radius * 1.6 && <p className="alarm">The start positions are farther apart than the fighting area. Make it larger or check the positions.</p>}
      </section>
      <div className="row">
        <Action
          disabled={arena.name.trim().length < 2 || arena.modes.length === 0}
          onClick={() => void act('saveArena', { id: start.id, arena }, 'Map saved').then((ok) => ok && onDone())}
        >
          Save map
        </Action>
        <Quiet onClick={onDone}>Cancel</Quiet>
      </div>
    </div>
  );
}

function Spot({ value, mapSize, onCapture, onChange }: { value: Position | null; mapSize: number; onCapture: () => void; onChange: (value: Position | null) => void }) {
  if (!value) {
    return (
      <Quiet onClick={onCapture}>
        <IconMapPin size="1.1rem" /> Save where they stand
      </Quiet>
    );
  }
  const point = toPoint(value, mapSize);
  const high = value.kind === 'world';
  return (
    <div className="slot" style={{ flexWrap: 'wrap' }}>
      <span className="grow num">
        {Math.round(point.x)}, {Math.round(point.z)}
        <span className="faint">{high ? ` at height ${value.y}` : ' on the ground'}</span>
      </span>
      {high ? (
        <NumberInput
          size="xs"
          w="6rem"
          aria-label="Height"
          value={value.y}
          onChange={(y) => onChange({ ...value, y: Number(y) || 0 })}
        />
      ) : (
        <Quiet bare onClick={() => onChange({ kind: 'world', x: Math.round(point.x * 10) / 10, y: 10, z: Math.round(point.z * 10) / 10 })}>
          Set height
        </Quiet>
      )}
      {high && (
        <Quiet bare onClick={() => onChange({ kind: 'map', x: point.x / mapSize + 0.5, y: point.z / mapSize + 0.5 })}>
          On the ground
        </Quiet>
      )}
      <Quiet bare aria-label="Take the position again" onClick={onCapture}>
        <IconMapPin size="1.1rem" />
      </Quiet>
      <Quiet bare aria-label="Remove this position" onClick={() => onChange(null)}>
        <IconTrash size="1.1rem" />
      </Quiet>
    </div>
  );
}
