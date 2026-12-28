import { LEVELS, LEVEL_LABEL, allCosmetics, type PlayerProfile, type StarChange, type Wardrobe } from '@hardpvp/shared';
import { useState } from 'react';
import { Ask } from '../ask.tsx';
import { Quiet } from '../bits.tsx';
import { Choice, Dialog, LongText, NumberBox, TextBox, Toggle } from '../controls.tsx';
import { COSMETIC_PART } from '../cosmetics.ts';
import { bigNumber } from '../stars.tsx';
import { count, t } from '../texts.ts';
import { useStaff } from './host.ts';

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

type Stat = 'kills' | 'deaths' | 'streetKills' | 'streetDeaths';
/** To put counts right. The K/D follows from them. */
export function CorrectStats({ profile: p, onClose }: { profile: PlayerProfile; onClose: () => void }) {
  const { act } = useStaff();
  const [stat, setStat] = useState<Stat>('kills');
  const [amount, setAmount] = useState(0);
  const [reason, setReason] = useState('');
  return (
    <Ask
      title={t('Correct the counts of {name}', { name: p.name })}
      button={t('Save counts')}
      ready={amount !== 0 && reason.trim().length >= 2}
      onSend={() => act('adjustStats', { playerId: p.id, stat, amount, reason }, t('Counts corrected'))}
      onClose={onClose}
    >
      <Choice
        label={t('What to correct')}
        value={stat}
        onChange={setStat}
        options={[
          { value: 'kills', label: t('Kills in matches') },
          { value: 'deaths', label: t('Deaths in matches') },
          { value: 'streetKills', label: t('Street kills') },
          { value: 'streetDeaths', label: t('Street deaths') },
        ]}
      />
      <NumberBox
        label={t('How many to add')}
        hint={t('Use a number below zero to take away.')}
        min={-1_000_000}
        max={1_000_000}
        value={amount}
        onChange={setAmount}
      />
      <p className="soft num">{t('From {before} to {after}.', { before: p.stats[stat], after: Math.max(0, p.stats[stat] + amount) })}</p>
      <TextBox label={t('Reason')} hint={t('Only staff see this, in the log.')} value={reason} maxLength={120} onChange={setReason} />
    </Ask>
  );
}

export function ChangeNumber({ profile: p, onClose }: { profile: PlayerProfile; onClose: () => void }) {
  const { act } = useStaff();
  const [number, setNumber] = useState(p.number);
  const [reason, setReason] = useState('');
  return (
    <Ask
      title={t('Change the ID of {name}', { name: p.name })}
      button={t('Change ID')}
      ready={number !== p.number && reason.trim().length >= 2}
      onSend={() => act('changeNumber', { playerId: p.id, number, reason }, t('ID changed'))}
      onClose={onClose}
    >
      <NumberBox
        label={t('New ID')}
        hint={t('Nobody else can ever get the ID they have now, and searching for it still finds them.')}
        min={1}
        max={999_999_999}
        value={number}
        onChange={setNumber}
      />
      <TextBox label={t('Reason')} hint={t('Only staff see this, in the log.')} value={reason} maxLength={120} onChange={setReason} />
    </Ask>
  );
}

export function GiveStars({ playerId, name, balance, onClose }: { playerId: string; name: string; balance: number; onClose: () => void }) {
  const { act } = useStaff();
  const [kind, setKind] = useState<StarChange>('bought');
  const [amount, setAmount] = useState(0);
  const [reason, setReason] = useState('');
  const takes = kind === 'refund';
  const change = takes ? -Math.abs(amount) : amount;
  return (
    <Ask
      title={t('Hard Stars of {name}', { name })}
      button={change < 0 ? t('Take Hard Stars') : t('Add Hard Stars')}
      ready={change !== 0 && (kind !== 'bought' || change > 0) && reason.trim().length >= 2}
      onSend={() => act('giveStars', { playerId, amount: change, kind, reason }, t('Balance changed'))}
      onClose={onClose}
    >
      <Choice
        label={t('Why')}
        value={kind}
        onChange={setKind}
        options={[
          { value: 'bought', label: t('They paid for them') },
          { value: 'refund', label: t('They got their money back') },
          { value: 'gift', label: t('A gift') },
          { value: 'fix', label: t('A correction') },
        ]}
      />
      <NumberBox
        label={takes ? t('How many to take back') : t('How many to add')}
        hint={kind === 'fix' || kind === 'gift' ? t('Use a number below zero to take away.') : undefined}
        min={kind === 'fix' || kind === 'gift' ? -10_000_000 : 0}
        max={10_000_000}
        value={amount}
        onChange={setAmount}
      />
      <p className="soft num">{t('From {before} to {after}.', { before: bigNumber(balance), after: bigNumber(balance + change) })}</p>
      <TextBox
        label={kind === 'bought' || takes ? t('Order number') : t('Reason')}
        hint={t('The player and staff can read this.')}
        value={reason}
        maxLength={120}
        onChange={setReason}
      />
    </Ask>
  );
}

/** Gives a Cosmetic without Hard Stars, or takes one back. */
export function GiveCosmetic({ playerId, name, owned, onClose }: { playerId: string; name: string; owned: string[]; onClose: () => void }) {
  const { act } = useStaff();
  const [take, setTake] = useState(false);
  const [id, setId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const options = allCosmetics().filter((c) => owned.includes(c.id) === take).map((c) => ({ value: c.id, label: `${t(COSMETIC_PART[c.part])}: ${c.name}` }));
  return (
    <Ask
      title={t('Store items of {name}', { name })}
      button={take ? t('Take back') : t('Give')}
      danger={take}
      ready={id !== null && reason.trim().length >= 2}
      onSend={() => act(take ? 'takeCosmetic' : 'giveCosmetic', { playerId, id, reason }, take ? t('Taken back') : t('Given'))}
      onClose={onClose}
    >
      <Choice
        label={t('What to do')}
        value={take ? 'take' : 'give'}
        onChange={(value) => {
          setTake(value === 'take');
          setId(null);
        }}
        options={[
          { value: 'give', label: t('Give one without Hard Stars') },
          { value: 'take', label: t('Take one back') },
        ]}
      />
      {options.length > 0 ? (
        <Choice key={String(take)} label={t('Which one')} placeholder={t('Pick one')} value={id} onChange={setId} options={options} />
      ) : (
        <p className="soft">{take ? t('They have none.') : t('They have all of them.')}</p>
      )}
      <TextBox label={t('Reason')} hint={take ? t('The player sees this.') : t('Only staff see this, in the log.')} value={reason} maxLength={120} onChange={setReason} />
    </Ask>
  );
}

/** Takes an uploaded Profile Banner down, and decides whether the Player may upload another. */
export function BannerPicture({ playerId, name, cosmetics: { picture, stopped }, onClose }: { playerId: string; name: string; cosmetics: Wardrobe; onClose: () => void }) {
  const { act } = useStaff();
  const [stop, setStop] = useState(false);
  const [reason, setReason] = useState('');
  return (
    <Ask
      title={t('Profile banner picture of {name}', { name })}
      button={stopped ? t('Allow uploads again') : picture ? t('Remove picture') : t('Stop uploads')}
      danger={!stopped}
      ready={reason.trim().length >= 2}
      onSend={() => act('removeBanner', { playerId, stop: !stopped && (stop || !picture), reason }, t('Done'))}
      onClose={onClose}
    >
      {picture && <img src={picture.url} alt={t('Their profile banner picture')} style={{ width: '100%', maxHeight: '14rem', objectFit: 'contain' }} />}
      {picture && !stopped && <Toggle label={t('Also stop them from uploading')} on={stop} onChange={setStop} />}
      <TextBox label={t('Reason')} hint={picture ? t('The player sees this.') : t('Only staff see this, in the log.')} value={reason} maxLength={120} onChange={setReason} />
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
