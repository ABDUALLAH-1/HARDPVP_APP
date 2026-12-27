import { LEVELS, LEVEL_LABEL } from '@hardpvp/shared';
import { useState, type ReactNode } from 'react';
import { Quiet } from '../bits.tsx';
import { Choice, Dialog, LongText, NumberBox, TextBox } from '../controls.tsx';
import { count, t } from '../texts.ts';
import { useStaff } from './host.ts';

/** A question with one answer button. It stays open when the answer did not go through. */
export function Ask({
  title,
  button,
  danger,
  ready = true,
  onSend,
  onClose,
  children,
}: { title: string; button: string; danger?: boolean; ready?: boolean; onSend: () => Promise<boolean>; onClose: () => void; children?: ReactNode }) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog onClose={onClose} title={title}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          void onSend().then((ok) => (ok ? onClose() : setBusy(false)));
        }}
      >
        {children}
        <Quiet danger={!!danger} type="submit" disabled={busy || !ready}>
          {button}
        </Quiet>
      </form>
    </Dialog>
  );
}

/** For when the code does not reach a player and staff know who they are. */
export function LinkByHand({ robloxId, name, onClose }: { robloxId: string; name: string; onClose: () => void }) {
  const { act } = useStaff();
  const [number, setNumber] = useState('');
  const value = Number(number.replace(/^#/, ''));
  return (
    <Ask
      title={t('Link {name}', { name })}
      button={t('Link')}
      ready={Number.isInteger(value) && value > 0}
      onSend={() => act('linkRoblox', { robloxId, number: value }, t('{name} is linked', { name }))}
      onClose={onClose}
    >
      <TextBox
        label={t('Their HARDPVP ID')}
        hint={t('Shown in their app while they are not linked yet. Only do this if you are sure it is them.')}
        placeholder="#507"
        value={number}
        autoFocus
        onChange={setNumber}
      />
    </Ask>
  );
}

const RANKS = LEVELS.flatMap((level) =>
  level === 'hardinet' ? [] : [1, 2, 3].map((tier) => ({ value: `${level} ${tier}`, label: `${LEVEL_LABEL[level]} ${'I'.repeat(tier)}` })),
);
/** To put a wrong result right. HARDINET is missing because only the leaderboard hands it out. */
export function SetRank({ playerId, name, onClose }: { playerId: string; name: string; onClose: () => void }) {
  const { act } = useStaff();
  const [ladder, setLadder] = useState('solo');
  const [rank, setRank] = useState<string | null>(null);
  const [level, tier] = (rank ?? '').split(' ');
  return (
    <Ask
      title={t('Set the rank of {name}', { name })}
      button={t('Set rank')}
      ready={rank !== null}
      onSend={() => act('setRank', { playerId, ladder, level, tier: Number(tier) }, t('{name} has a new rank', { name }))}
      onClose={onClose}
    >
      <Choice label={t('Ladder')} value={ladder} onChange={setLadder} options={[{ value: 'solo', label: '1v1' }, { value: 'team', label: t('2v2 and 3v3') }]} />
      <Choice label={t('New rank')} hint={t('They start it with no bars filled.')} placeholder={t('Pick a rank')} value={rank} onChange={setRank} options={RANKS} />
    </Ask>
  );
}

/** A Kick from the Game Server, or a Game Ban. */
export function Reason({ kind, id, name, onClose }: { kind: 'kick' | 'ban'; id: string; name: string; onClose: () => void }) {
  const { act } = useStaff();
  const [reason, setReason] = useState('');
  const [hours, setHours] = useState('24');
  const kick = kind === 'kick';
  return (
    <Ask
      title={kick ? t('Kick {name}', { name }) : t('Ban {name}', { name })}
      button={kick ? t('Kick') : t('Ban')}
      danger
      ready={reason.trim().length >= 2}
      onSend={() =>
        kick
          ? act('kick', { robloxId: id, reason }, t('Kick is waiting in line'))
          : act('ban', { playerId: id, reason, hours: hours === 'forever' ? null : Number(hours) }, t('{name} is banned', { name }))
      }
      onClose={onClose}
    >
      <TextBox label={t('Reason')} hint={t('The player sees this.')} value={reason} maxLength={120} autoFocus onChange={setReason} />
      {!kick && (
        <Choice
          label={t('For how long')}
          hint={t('This keeps them out of the game and its queue. It does not ban them on Discord.')}
          value={hours}
          onChange={setHours}
          options={[
            { value: '1', label: t('1 hour') },
            { value: '24', label: t('1 day') },
            { value: '168', label: t('1 week') },
            { value: '720', label: t('30 days') },
            { value: 'forever', label: t('For good') },
          ]}
        />
      )}
    </Ask>
  );
}

export function Warn({ playerId, name, points, onClose }: { playerId: string; name: string; points: number; onClose: () => void }) {
  const { act, data } = useStaff();
  const [reason, setReason] = useState('');
  const [more, setMore] = useState(1);
  const { warningLimit: limit, warningBanHours } = data.settings;
  return (
    <Ask
      title={t('Warn {name}', { name })}
      button={t('Warn')}
      danger
      ready={reason.trim().length >= 2}
      onSend={() => act('warn', { playerId, reason, points: more }, t('{name} got a warning', { name }))}
      onClose={onClose}
    >
      <TextBox label={t('Reason')} hint={t('The player sees this.')} value={reason} maxLength={120} autoFocus onChange={setReason} />
      <NumberBox label={t('Points')} min={1} max={5} value={more} onChange={setMore} />
      <p className={points + more >= limit ? 'alarm' : 'soft'}>
        {points + more >= limit
          ? count(warningBanHours, 'This is point {points} of {limit}, so they are also banned for {n} hour.', 'This is point {points} of {limit}, so they are also banned for {n} hours.', {
              points: points + more,
              limit,
            })
          : t('They will have {points} of {limit} points.', { points: points + more, limit })}
      </p>
    </Ask>
  );
}

/** Closes something with words for the player, such as a Report or an Appeal. */
export function Answer({ title, button, danger, onSend, onClose }: { title: string; button: string; danger?: boolean; onSend: (answer: string) => Promise<boolean>; onClose: () => void }) {
  const [answer, setAnswer] = useState('');
  return (
    <Ask title={title} button={button} danger={!!danger} onSend={() => onSend(answer)} onClose={onClose}>
      <LongText label={t('Answer')} hint={t('The player sees this. You can leave it empty.')} value={answer} maxLength={300} onChange={setAnswer} />
    </Ask>
  );
}
