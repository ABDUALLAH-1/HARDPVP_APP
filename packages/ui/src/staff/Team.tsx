import { INFRACTION_KINDS, type Infraction, type InfractionKind, type Leave, type QuotaState, type Shift, type TeamMember, type TeamPage, type AdminAction, type AdminInput } from '@hardpvp/shared';
import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Ask } from '../ask.tsx';
import { Action, Empty, Person, Quiet, Tabs, ago, useTime } from '../bits.tsx';
import { Choice, TextBox } from '../controls.tsx';
import { count, dateText, facts, mark, t } from '../texts.ts';
import { useStaff, useView } from './host.ts';
import { Evidence, EvidenceLinks, Why, linksFit, linksIn } from './Why.tsx';

const INFRACTION: Record<InfractionKind, string> = {
  notice: mark('Notice'),
  inactivity: mark('Inactivity'),
  warning: mark('Staff warning'),
  strike: mark('Strike'),
  demotion: mark('Demotion'),
  termination: mark('Termination'),
};
const QUOTA: Record<QuotaState, string> = {
  met: mark('Quota met'),
  progress: mark('On the way'),
  none: mark('Nothing yet'),
  leave: mark('Excused, on Leave'),
  free: '',
};
const LEAVE: Record<Leave['state'], string> = { pending: mark('Waiting for an answer'), approved: mark('Approved'), denied: mark('Refused'), ended: mark('Over') };
const day = (at: number) => dateText(at, { dateStyle: 'medium' });
const worked = (ms: number): string => {
  const all = Math.floor(ms / 60_000);
  return all < 60 ? t('{minutes} min', { minutes: all }) : t('{hours} h {minutes} min', { hours: Math.floor(all / 60), minutes: all % 60 });
};

type Tab = 'shifts' | 'leaves' | 'infractions' | 'promotions' | 'feedback' | 'former';
type Asking = { kind: 'infract' | 'promote' | 'recommend'; member: TeamMember } | { kind: 'leave' | 'wave' };

/** The Staff Team: who works how much, who is away, and how they do. */
export function Team() {
  const { can, act, openFile } = useStaff();
  const [back, setBack] = useState(0);
  const { data, error, reload } = useView('team', { back: String(back) }, 10_000);
  const [tab, setTab] = useState<Tab>('shifts');
  const [asking, setAsking] = useState<Asking | null>(null);
  if (!data) return error ? <p className="alarm">{error}</p> : <Empty title={t('Loading')} />;
  const { me, wave, members, leaves, infractions, promotions, feedback, former, ranks } = data;
  const run = <A extends AdminAction>(action: A, input: AdminInput<A>, done: string) => () => void act(action, input, done).then(reload);
  const close = () => {
    setAsking(null);
    reload();
  };
  const waiting = can('decideLeave') ? leaves.filter((l) => l.state === 'pending').length : 0;
  const myLeave = leaves.find((l) => l.player.id === me.id && (l.state === 'pending' || l.state === 'approved'));
  return (
    <div className="stack" style={{ gap: '1.4rem' }}>
      <MyShift shift={me.shift} onChange={reload}>
        {myLeave ? (
          <Quiet onClick={run('endLeave', { id: myLeave.id }, t('Leave ended'))}>{myLeave.state === 'pending' ? t('Take back your Leave request') : t('End your Leave')}</Quiet>
        ) : (
          <Quiet onClick={() => setAsking({ kind: 'leave' })}>{t('Ask for a Leave')}</Quiet>
        )}
      </MyShift>
      <Tabs
        label={t('Staff Team')}
        value={tab}
        onChange={setTab}
        options={[
          ['shifts', t('Shifts')],
          ['leaves', t('Leaves'), waiting],
          ['infractions', t('Infractions')],
          ['promotions', t('Staff Promotions')],
          ['feedback', t('Staff Feedback')],
          ['former', t('Former staff')],
        ]}
      />
      {tab === 'shifts' && (
        <>
          <div className="row wrap between">
            <div className="row">
              <Quiet bare aria-label={t('The Wave before')} disabled={back >= 52} onClick={() => setBack(back + 1)}>
                <ChevronLeft size="1.1rem" className="turns" aria-hidden />
              </Quiet>
              <strong>{t('Wave from {from} to {until}', { from: day(wave.from), until: day(wave.until) })}</strong>
              <Quiet bare aria-label={t('The Wave after')} disabled={back === 0} onClick={() => setBack(back - 1)}>
                <ChevronRight size="1.1rem" className="turns" aria-hidden />
              </Quiet>
            </div>
            {can('manageShifts') && back === 0 && <Quiet onClick={() => setAsking({ kind: 'wave' })}>{t('Start a new Wave')}</Quiet>}
          </div>
          {members.length === 0 && <Empty title={t('Nobody is on the Staff Team yet')} />}
          <div className="list">
            {members.map((m) => (
              <div key={m.player.id}>
                <Person
                  player={m.player}
                  {...(can('players') ? { onOpen: () => openFile(m.player.id) } : {})}
                  detail={
                    <>
                      <span className="row wrap soft" style={{ gap: '.1rem .9rem', fontSize: '.92rem' }}>
                        {m.rank && <bdi>{m.rank}</bdi>}
                        <span>{t('On the team since {date}', { date: day(m.since) })}</span>
                        {m.stars !== null && (
                          <span className="row num" style={{ gap: '.25rem' }}>
                            <Star size=".9rem" aria-label={t('Stars')} /> {m.stars} ({m.ratings})
                          </span>
                        )}
                        {m.infractions > 0 && <span className="alarm">{count(m.infractions, '{n} Infraction', '{n} Infractions')}</span>}
                      </span>
                      {(m.shift || m.onLeaveUntil) && (
                        <span style={{ display: 'block', fontSize: '.92rem' }}>
                          {m.shift ? shiftText(m.shift) : t('On Leave until {date}', { date: day(m.onLeaveUntil!) })}
                        </span>
                      )}
                    </>
                  }
                  end={
                    <span className="stack num" style={{ gap: '.1rem', textAlign: 'end' }}>
                      <strong>
                        {worked(m.workedMs)}
                        {m.quotaMinutes > 0 && <span className="faint"> / {worked(m.quotaMinutes * 60_000)}</span>}
                      </strong>
                      <span className={m.quota === 'none' ? 'alarm' : 'soft'}>{facts(count(m.shifts, '{n} Shift', '{n} Shifts'), QUOTA[m.quota] && t(QUOTA[m.quota]))}</span>
                    </span>
                  }
                />
                {m.player.id !== me.id && (
                  <span className="deeds-row" style={{ padding: '0 .4rem .7rem' }}>
                    {can('manageShifts') && m.shift && <Quiet onClick={run('endShift', { playerId: m.player.id }, t('Shift ended'))}>{t('End Shift')}</Quiet>}
                    {can('infract') && <Quiet danger onClick={() => setAsking({ kind: 'infract', member: m })}>{t('Infraction')}</Quiet>}
                    {can('promote') && ranks.length > m.rankIndex + 1 && <Quiet onClick={() => setAsking({ kind: 'promote', member: m })}>{t('Promote')}</Quiet>}
                    {!can('promote') && <Quiet onClick={() => setAsking({ kind: 'recommend', member: m })}>{t('Recommend')}</Quiet>}
                  </span>
                )}
              </div>
            ))}
          </div>
        </>
      )}
      {tab === 'leaves' && (
        <List rows={leaves} empty={t('No Leaves in this Wave.')}>
          {(l) => (
            <div className="entry" key={l.id} style={l.state === 'denied' || l.state === 'ended' ? { opacity: 0.6 } : undefined}>
              <div className="grow">
                <p>
                  <strong><bdi>{l.player.name}</bdi></strong> <bdi>{l.reason}</bdi>
                </p>
                <p className="soft">{facts(t('{from} to {until}', { from: day(l.from), until: day(l.until) }), t(LEAVE[l.state]), l.by)}</p>
              </div>
              {can('decideLeave') && l.state === 'pending' && (
                <span className="deeds-row">
                  <Quiet onClick={run('decideLeave', { id: l.id, accepted: true }, t('Leave approved'))}>{t('Approve')}</Quiet>
                  <Quiet danger onClick={run('decideLeave', { id: l.id, accepted: false }, t('Leave refused'))}>{t('Refuse')}</Quiet>
                </span>
              )}
              {can('decideLeave') && l.state === 'approved' && <Quiet onClick={run('endLeave', { id: l.id }, t('Leave ended'))}>{t('End')}</Quiet>}
            </div>
          )}
        </List>
      )}
      {tab === 'infractions' && (
        <>
          {!can('infract') && <p className="soft">{t('You only see your own.')}</p>}
          <List rows={infractions} empty={t('No Infractions.')}>
            {(i: Infraction) => (
              <div className="entry" key={i.id} style={i.counts ? undefined : { opacity: 0.6 }}>
                <div className="grow">
                  <p>
                    <strong><bdi>{i.player.name}</bdi></strong> {t(INFRACTION[i.kind])}
                  </p>
                  <p><bdi>{i.reason}</bdi></p>
                  <p className="soft">
                    {i.voided ? t('Taken back by {name}', { name: i.voided.by }) : i.until ? t('Counts until {date}', { date: day(i.until) }) : t('Counts for good')}
                  </p>
                  <EvidenceLinks links={i.evidence} />
                  {i.counts && can('infract') && i.player.id !== me.id && (
                    <button type="button" className="link" onClick={run('voidInfraction', { id: i.id }, t('Infraction taken back'))}>{t('Take back')}</button>
                  )}
                </div>
                <By at={i.at} by={i.by} />
              </div>
            )}
          </List>
        </>
      )}
      {tab === 'promotions' && (
        <List rows={promotions} empty={t('No Staff Promotions yet.')}>
          {(p) => (
            <div className="entry" key={p.id}>
              <div className="grow">
                <p>
                  <strong><bdi>{p.player.name}</bdi></strong> {p.from ? t('from {before} to {after}', { before: p.from, after: p.to }) : t('to {after}', { after: p.to })}
                </p>
                <p className="soft"><bdi>{p.reason}</bdi></p>
              </div>
              <By at={p.at} by={p.by} />
            </div>
          )}
        </List>
      )}
      {tab === 'feedback' && (
        <>
          <p className="soft">{t('Players rate staff on their profile, once a day each.')}</p>
          <List rows={feedback} empty={t('No Staff Feedback yet.')}>
            {(f) => (
              <div className="entry" key={`${f.id} ${f.about.id}`}>
                <div className="grow">
                  <p className="num">
                    <strong><bdi>{f.about.name}</bdi></strong> {t('{n} of 5 stars', { n: f.stars })}
                  </p>
                  {f.text && <p><bdi>{f.text}</bdi></p>}
                  {can('deleteFeedback') && (
                    <button type="button" className="link" onClick={run('deleteFeedback', { id: f.id }, t('Deleted'))}>{t('Delete')}</button>
                  )}
                </div>
                <By at={f.at} by={f.from?.name ?? ''} />
              </div>
            )}
          </List>
        </>
      )}
      {tab === 'former' && (
        <List rows={former} empty={t('Nobody has left the Staff Team.')}>
          {(f) => (
            <div className="row between" key={`${f.player.id} ${f.leftAt}`} style={{ padding: '.45rem 0' }}>
              <strong><bdi>{f.player.name}</bdi></strong>
              <span className="soft">{t('{from} to {until}', { from: day(f.since), until: day(f.leftAt) })}</span>
            </div>
          )}
        </List>
      )}
      {asking?.kind === 'infract' && <Infract member={asking.member} onClose={close} />}
      {asking?.kind === 'promote' && <Promote member={asking.member} ranks={ranks} onClose={close} />}
      {asking?.kind === 'recommend' && <Recommend member={asking.member} onClose={close} />}
      {asking?.kind === 'leave' && <AskLeave onClose={close} />}
      {asking?.kind === 'wave' && (
        <Ask title={t('Start a new Wave?')} button={t('Start a new Wave')} onSend={() => act('endWave', {}, t('A new Wave began'))} onClose={close}>
          <p className="soft">{t('Everybody starts from zero now. The Shifts of before stay, but Waves are counted from today on.')}</p>
        </Ask>
      )}
    </div>
  );
}

const shiftText = (shift: Shift): string => facts(shift.onBreak ? t('On a break') : t('On Shift'), worked(shift.workedMs), shift.afk && t('has not moved for a while'));

function MyShift({ shift, onChange, children }: { shift: Shift | null; onChange: () => void; children: ReactNode }) {
  const { act } = useStaff();
  useTime(30_000);
  const run = (what: 'start' | 'break' | 'end', done: string) => () => void act('shift', { do: what }, done).then(onChange);
  return (
    <section className="row wrap">
      <span className="grow">
        <strong>{shift ? shiftText(shift) : t('You are not on Shift')}</strong>
        <span className="soft" style={{ display: 'block' }}>{t('In the game: ;shift starts and ends it, ;break pauses it.')}</span>
      </span>
      {!shift && <Action onClick={run('start', t('Your Shift started'))}>{t('Start Shift')}</Action>}
      {shift && <Quiet onClick={run('break', shift.onBreak ? t('Your Shift goes on') : t('Your break started'))}>{shift.onBreak ? t('Come back') : t('Take a break')}</Quiet>}
      {shift && <Quiet danger onClick={run('end', t('Shift ended'))}>{t('End Shift')}</Quiet>}
      {children}
    </section>
  );
}

function List<T>({ rows, empty, children }: { rows: readonly T[]; empty: string; children: (row: T) => ReactNode }) {
  if (rows.length === 0) return <p className="soft">{empty}</p>;
  return <div className="list">{rows.map(children)}</div>;
}
const By = ({ at, by }: { at: number; by: string }) => (
  <span className="faint" style={{ textAlign: 'end' }}>
    <bdi>{by}</bdi>
    <br />
    {ago(at)}
  </span>
);

function Infract({ member: { player }, onClose }: { member: TeamMember; onClose: () => void }) {
  const { act } = useStaff();
  const [kind, setKind] = useState<InfractionKind>('warning');
  const [reason, setReason] = useState('');
  const [links, setLinks] = useState('');
  return (
    <Ask
      title={t('Infraction for {name}', { name: player.name })}
      button={t('Give Infraction')}
      danger
      ready={reason.trim().length >= 2 && linksFit(links)}
      onSend={() => act('infract', { playerId: player.id, kind, reason, evidence: linksIn(links) }, t('Infraction given'))}
      onClose={onClose}
    >
      <Choice label={t('Kind')} value={kind} onChange={setKind} options={INFRACTION_KINDS.map((value) => ({ value, label: t(INFRACTION[value]) }))} />
      {kind === 'demotion' && <p className="alarm">{t('RockHard Bot moves them one Staff Rank down.')}</p>}
      {kind === 'termination' && <p className="alarm">{t('RockHard Bot takes all their Staff Ranks.')}</p>}
      <Why value={reason} onChange={setReason} hint={t('They see this.')} />
      <Evidence value={links} onChange={setLinks} />
    </Ask>
  );
}

function Promote({ member: { player, rankIndex }, ranks, onClose }: { member: TeamMember; ranks: TeamPage['ranks']; onClose: () => void }) {
  const { act } = useStaff();
  const higher = ranks.slice(rankIndex + 1);
  const [to, setTo] = useState<string | null>(higher[0]?.id ?? null);
  const [reason, setReason] = useState('');
  return (
    <Ask
      title={t('Promote {name}', { name: player.name })}
      button={t('Promote')}
      ready={to !== null && reason.trim().length >= 2}
      onSend={() => act('promote', { playerId: player.id, to: to!, reason }, t('{name} was promoted', { name: player.name }))}
      onClose={onClose}
    >
      <Choice label={t('New Staff Rank')} value={to} onChange={setTo} options={higher.map(({ id, name }) => ({ value: id, label: name }))} />
      <TextBox label={t('Reason')} value={reason} maxLength={120} onChange={setReason} />
    </Ask>
  );
}
function Recommend({ member: { player }, onClose }: { member: TeamMember; onClose: () => void }) {
  const { act } = useStaff();
  const [reason, setReason] = useState('');
  return (
    <Ask
      title={t('Recommend {name}', { name: player.name })}
      button={t('Recommend')}
      ready={reason.trim().length >= 2}
      onSend={() => act('recommend', { playerId: player.id, reason }, t('Sent'))}
      onClose={onClose}
    >
      <TextBox label={t('Why should they be promoted?')} value={reason} maxLength={120} autoFocus onChange={setReason} />
    </Ask>
  );
}

const DAY = 86_400_000;
/** The day as a date field writes it, where they are. */
const fieldDay = (at: number): string => new Date(at - new Date(at).getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const startOf = (text: string): number => new Date(`${text}T00:00`).getTime();
function AskLeave({ onClose }: { onClose: () => void }) {
  const { act, data } = useStaff();
  const [from, setFrom] = useState(fieldDay(Date.now()));
  const [until, setUntil] = useState(fieldDay(Date.now() + 7 * DAY));
  const [reason, setReason] = useState('');
  return (
    <Ask
      title={t('Ask for a Leave')}
      button={t('Send')}
      ready={!!from && !!until && until > from && reason.trim().length >= 2}
      onSend={() => act('askLeave', { from: startOf(from), until: startOf(until), reason }, t('Sent. Somebody will decide about it.'))}
      onClose={onClose}
    >
      <p className="soft">{count(data.settings.leaveDays, 'At most {n} day. While you are away nobody expects Shifts from you.', 'At most {n} days. While you are away nobody expects Shifts from you.')}</p>
      <div className="fields">
        <TextBox label={t('From')} type="date" value={from} onChange={setFrom} />
        <TextBox label={t('Back on')} type="date" value={until} onChange={setUntil} />
      </div>
      <TextBox label={t('Reason')} hint={t('Only staff see this.')} value={reason} maxLength={120} onChange={setReason} />
    </Ask>
  );
}
