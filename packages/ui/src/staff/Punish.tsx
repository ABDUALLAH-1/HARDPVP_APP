import { GAME_TEAMS, type GameTeam, type Punishment, type PunishmentKind } from '@hardpvp/shared';
import { useState } from 'react';
import { Ask } from '../ask.tsx';
import { Quiet, ago } from '../bits.tsx';
import { Choice, NumberBox, TextBox } from '../controls.tsx';
import { dateText, facts, mark, t } from '../texts.ts';
import { useStaff, useView } from './host.ts';
import { Evidence, EvidenceLinks, Why, linksFit, linksIn } from './Why.tsx';

export const TEAM_NAME: Record<GameTeam, string> = {
  Civilian: mark('Civilian'),
  Police: mark('Police team'),
  Sheriff: mark('Sheriff team'),
  Fire: mark('Fire team'),
  DOT: mark('DOT team'),
};
export const PUNISHMENT: Record<PunishmentKind, string> = { kick: mark('Kick'), teamBan: mark('Team Ban'), bolo: mark('Bolo') };

export function HowLong({ value, onChange, hint }: { value: string; onChange: (value: string) => void; hint?: string }) {
  return (
    <Choice
      label={t('For how long')}
      hint={hint}
      value={value}
      onChange={onChange}
      options={[
        { value: '1', label: t('1 hour') },
        { value: '24', label: t('1 day') },
        { value: '168', label: t('1 week') },
        { value: '720', label: t('30 days') },
        { value: 'forever', label: t('For good') },
      ]}
    />
  );
}
export const hoursOf = (value: string): number | null => (value === 'forever' ? null : Number(value));

export function TeamBan({ playerId, name, onClose }: { playerId: string; name: string; onClose: () => void }) {
  const { act } = useStaff();
  const [team, setTeam] = useState<GameTeam>('Police');
  const [hours, setHours] = useState('24');
  const [reason, setReason] = useState('');
  const [links, setLinks] = useState('');
  return (
    <Ask
      title={t('Team Ban for {name}', { name })}
      button={t('Give Team Ban')}
      danger
      ready={reason.trim().length >= 2 && linksFit(links)}
      onSend={() => act('teamBan', { playerId, team, hours: hoursOf(hours), reason, evidence: linksIn(links) }, t('{name} has a Team Ban', { name }))}
      onClose={onClose}
    >
      <p className="soft">{t('They can still play. When they pick this team they are told to leave it, and kicked if they stay.')}</p>
      <Choice label={t('ER:LC team')} value={team} onChange={setTeam} options={GAME_TEAMS.map((value) => ({ value, label: t(TEAM_NAME[value]) }))} />
      <Why value={reason} onChange={setReason} />
      <HowLong value={hours} onChange={setHours} />
      <Evidence value={links} onChange={setLinks} />
    </Ask>
  );
}

function NewBolo({ onClose }: { onClose: () => void }) {
  const { act } = useStaff();
  const [username, setUsername] = useState('');
  const [hours, setHours] = useState('forever');
  const [reason, setReason] = useState('');
  const [links, setLinks] = useState('');
  return (
    <Ask
      title={t('New Bolo')}
      button={t('Start Bolo')}
      danger
      ready={username.trim().length >= 3 && reason.trim().length >= 2 && linksFit(links)}
      onSend={() => act('bolo', { username, hours: hoursOf(hours), reason, evidence: linksIn(links) }, t('{name} is banned', { name: username.trim() }))}
      onClose={onClose}
    >
      <TextBox label={t('Roblox username')} dir="ltr" value={username} maxLength={20} autoFocus onChange={setUsername} />
      <Why value={reason} onChange={setReason} autoFocus={false} />
      <HowLong value={hours} onChange={setHours} />
      <Evidence value={links} onChange={setLinks} />
    </Ask>
  );
}

/** Bans waiting for Roblox accounts that never used HARDPVP. */
export function Bolos() {
  const { data, reload } = useView<{ bolos: Punishment[] }>('bolos', undefined, 15_000);
  const [adding, setAdding] = useState(false);
  return (
    <section className="stack">
      <div className="row between wrap">
        <div>
          <h2>{t('Bolos')}</h2>
          <p className="soft">{t('A Bolo bans a Roblox account that never used HARDPVP. They are kicked as soon as they join.')}</p>
        </div>
        <Quiet onClick={() => setAdding(true)}>{t('New Bolo')}</Quiet>
      </div>
      {data?.bolos.length === 0 && <p className="soft">{t('No Bolos.')}</p>}
      <div className="list">
        {data?.bolos.map((bolo) => (
          <PunishmentRow key={bolo.id} punishment={bolo} named reload={reload} />
        ))}
      </div>
      {adding && (
        <NewBolo
          onClose={() => {
            setAdding(false);
            reload();
          }}
        />
      )}
    </section>
  );
}

export function PunishmentRow({ punishment: p, named = false, reload }: { punishment: Punishment; named?: boolean; reload: () => void }) {
  const { can, act } = useStaff();
  const [undoing, setUndoing] = useState(false);
  const over = !!p.undone || (p.until !== null && p.until <= Date.now());
  return (
    <div className="entry" style={over ? { opacity: 0.6 } : undefined}>
      <div className="grow">
        <p>
          <strong>
            <bdi>{named ? p.name : t(PUNISHMENT[p.kind])}</bdi>
          </strong>{' '}
          <bdi>{p.reason}</bdi>
        </p>
        <p className="soft">
          {facts(
            p.team && t(TEAM_NAME[p.team]),
            p.kind !== 'kick' && (p.until ? t('Until {date}', { date: dateText(p.until) }) : t('For good')),
            p.metAt && t('Found {when}', { when: ago(p.metAt) }),
            p.undone && t('Taken back by {name}', { name: p.undone.by }),
          )}
        </p>
        {p.undone?.reason && <p className="soft"><bdi>{p.undone.reason}</bdi></p>}
        <EvidenceLinks links={p.evidence} />
        {p.kind !== 'kick' && !over && can('undoPunishment') && (
          <button type="button" className="link" onClick={() => setUndoing(true)}>
            {t('Take back')}
          </button>
        )}
      </div>
      <span className="faint" style={{ textAlign: 'end' }}>
        <bdi>{p.by}</bdi>
        <br />
        {ago(p.at)}
      </span>
      {undoing && (
        <TakeBack
          title={t('Take back this {what}?', { what: t(PUNISHMENT[p.kind]) })}
          must
          onSend={(reason) => act('undoPunishment', { id: p.id, reason }, t('Taken back'))}
          onClose={() => {
            setUndoing(false);
            reload();
          }}
        />
      )}
    </div>
  );
}

/** Undoes something staff did, with the reason next to it afterwards. */
export function TakeBack({ title, must = false, onSend, onClose }: { title: string; must?: boolean; onSend: (reason: string) => Promise<boolean>; onClose: () => void }) {
  const [reason, setReason] = useState('');
  return (
    <Ask title={title} button={t('Take back')} ready={!must || reason.trim().length >= 2} onSend={() => onSend(reason)} onClose={onClose}>
      <TextBox label={must ? t('Reason') : t('Reason (optional)')} hint={t('Only staff see this.')} value={reason} maxLength={120} autoFocus onChange={setReason} />
    </Ask>
  );
}

type Many = 'warn' | 'kick' | 'ban';
/** The same for up to five Players. */
export function PunishMany({ players, onClose }: { players: readonly { id: string; name: string }[]; onClose: () => void }) {
  const { host, can } = useStaff();
  const kinds = ([['warn', t('Warn')], ['kick', t('Kick')], ['ban', t('Ban')]] as const).filter(([kind]) => can(kind));
  const [kind, setKind] = useState<Many | null>(kinds[0]?.[0] ?? null);
  const [reason, setReason] = useState('');
  const [links, setLinks] = useState('');
  const [points, setPoints] = useState(1);
  const [hours, setHours] = useState('24');
  const send = async (): Promise<boolean> => {
    try {
      const { done, failed } = await host.run<{ done: string[]; failed: { name: string; why: string }[] }>('punishMany', {
        kind, playerIds: players.map((p) => p.id), reason, evidence: linksIn(links), points, hours: hoursOf(hours),
      });
      for (const { name, why } of failed) host.notify('bad', `${name}: ${why}`);
      if (done.length > 0) host.notify('good', t('Done for {n} of {all} players', { n: done.length, all: players.length }));
      return true;
    } catch (error) {
      host.notify('bad', error instanceof Error ? error.message : t('Something went wrong. Try again.'));
      return false;
    }
  };
  return (
    <Ask title={t('Punish several players')} button={t('Do it for all of them')} danger ready={!!kind && reason.trim().length >= 2 && linksFit(links)} onSend={send} onClose={onClose}>
      <p>{players.map((p) => p.name).join(', ')}</p>
      <Choice label={t('What to do')} value={kind} onChange={setKind} options={kinds.map(([value, label]) => ({ value, label }))} />
      <Why value={reason} onChange={setReason} />
      {kind === 'warn' && <NumberBox label={t('Points')} min={1} max={5} value={points} onChange={setPoints} />}
      {kind === 'ban' && <HowLong value={hours} onChange={setHours} />}
      <Evidence value={links} onChange={setLinks} />
    </Ask>
  );
}
