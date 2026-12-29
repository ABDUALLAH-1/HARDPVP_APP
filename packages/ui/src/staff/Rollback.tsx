import type { RollbackRow } from '@hardpvp/shared';
import { useState } from 'react';
import { Action, Quiet, ago } from '../bits.tsx';
import { NumberBox, TextBox, Toggle } from '../controls.tsx';
import { count, t } from '../texts.ts';
import { useStaff } from './host.ts';

/** Raid Rollback: takes back what one account did with commands. Nothing happens before somebody picked from the list. */
export function Rollback() {
  const { host, act } = useStaff();
  const [username, setUsername] = useState('');
  const [minutes, setMinutes] = useState(15);
  const [found, setFound] = useState<{ username: string; minutes: number; rows: RollbackRow[] } | null>(null);
  const [left, setLeft] = useState<readonly string[]>([]);
  const chosen = found?.rows.filter(({ id }) => !left.includes(id)) ?? [];
  const look = async () => {
    try {
      const query = { username: username.trim(), minutes };
      const { rows } = await host.see<{ rows: RollbackRow[] }>('raid', { username: query.username, minutes: String(minutes) });
      setFound({ ...query, rows });
      setLeft([]);
    } catch (error) {
      host.notify('bad', error instanceof Error ? error.message : t('Something went wrong. Try again.'));
    }
  };
  return (
    <div className="stack">
      <p className="soft">{t('For when somebody abuses their commands. Write whose, look at what they did, then take it back. Take their access away first, or they go on.')}</p>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          void look();
        }}
      >
        <div className="fields">
          <TextBox label={t('Roblox username')} dir="ltr" value={username} maxLength={20} onChange={setUsername} />
          <NumberBox label={t('Minutes to look back')} min={5} max={1440} value={minutes} onChange={setMinutes} />
        </div>
        <div>
          <Quiet type="submit" disabled={username.trim().length < 3}>
            {t('Look')}
          </Quiet>
        </div>
      </form>
      {found?.rows.length === 0 && <p className="soft">{t('Nothing there that can be taken back.')}</p>}
      {found && found.rows.length > 0 && (
        <>
          <div className="list">
            {found.rows.map((row) => (
              <div className="row between" key={row.id} style={{ padding: '.45rem 0' }}>
                <Toggle name={row.did} on={!left.includes(row.id)} onChange={(on) => setLeft(on ? left.filter((id) => id !== row.id) : [...left, row.id])} />
                <span className="grow">
                  <bdi dir="ltr">{row.did}</bdi>
                  <span className="soft" style={{ display: 'block' }}>
                    {t('Taken back with')} <bdi dir="ltr">{row.undo}</bdi>
                  </span>
                </span>
                <span className="faint">{ago(row.at)}</span>
              </div>
            ))}
          </div>
          <div>
            <Action
              disabled={chosen.length === 0}
              onClick={() =>
                void act('rollback', { username: found.username, minutes: found.minutes, ids: chosen.slice(0, 100).map(({ id }) => id) }, t('Raid Rollback is waiting in line')).then((ok) => ok && setFound(null))
              }
            >
              {count(Math.min(100, chosen.length), 'Take back {n} thing', 'Take back {n} things')}
            </Action>
          </div>
        </>
      )}
    </div>
  );
}
