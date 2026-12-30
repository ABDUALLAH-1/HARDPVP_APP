import { IMPORTANCE, LEVELS, LEVEL_LABEL, MODES, champion, type CommunityEvent, type EventInput, type Importance, type Level, type AdminAction, type AdminInput } from '@hardpvp/shared';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Action, Empty, Quiet } from '../bits.tsx';
import { BracketView } from '../bracket.tsx';
import { Choice, LongText, NumberBox, TextBox, Toggle } from '../controls.tsx';
import { count, dateText, facts, listText, mark, t } from '../texts.ts';
import { Ask } from '../ask.tsx';
import { bigNumber } from '../stars.tsx';
import { useStaff, useView } from './host.ts';
import { inputTime } from './time.ts';

const DAY = 86_400_000;
const blank = (): EventInput => ({ title: '', description: '', mode: '1v1', startsAt: Date.now() + DAY, published: false, signUp: true, maxTeams: 16, prize: '', prizeStars: 0, importance: 'normal', imageUrl: '', color: '', minRank: null, maxRank: null });
/** Only what staff write. The backend keeps the teams and the bracket apart. */
const inputOf = ({ title, description, mode, startsAt, published, signUp, maxTeams, prize, prizeStars, importance, imageUrl, color, minRank, maxRank }: CommunityEvent): EventInput => ({
  title,
  description,
  mode,
  startsAt,
  published,
  signUp,
  maxTeams,
  prize,
  prizeStars,
  importance,
  imageUrl,
  color,
  minRank,
  maxRank,
});
const IMPORTANT: Record<Importance, string> = { low: mark('Low'), normal: mark('Normal'), high: mark('High'), featured: mark('Featured, pinned on top') };

export function Events() {
  const { can } = useStaff();
  const list = useView('events', undefined, 5_000);
  const [editing, setEditing] = useState<{ id: string | null; event: EventInput } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  if (editing) {
    return (
      <Editor
        start={editing}
        onDone={() => {
          setEditing(null);
          list.reload();
        }}
      />
    );
  }
  const event = list.data?.events.find((e) => e.id === open);
  if (event) return <Running event={event} reload={list.reload} onBack={() => setOpen(null)} onEdit={() => setEditing({ id: event.id, event: inputOf(event) })} />;
  return (
    <div className="stack">
      {can('saveEvent') && (
        <div>
          <Quiet onClick={() => setEditing({ id: null, event: blank() })}>{t('Add an event')}</Quiet>
        </div>
      )}
      {list.error && !list.data && <p className="alarm">{list.error}</p>}
      {list.data?.events.length === 0 && <Empty title={t('No events yet')} />}
      <div className="list">
        {list.data?.events.map((e) => (
          <div className="entry" key={e.id} style={{ alignItems: 'center' }}>
            <span className="grow">
              <strong>{e.title}</strong>
              <span className="soft" style={{ display: 'block' }}>
                {facts(
                  e.mode,
                  dateText(e.startsAt),
                  e.importance !== 'normal' && t(IMPORTANT[e.importance]),
                  !e.published && t('hidden from players'),
                  e.signUp && t('{teams} of {max} teams', { teams: e.teams.length, max: e.maxTeams }),
                  e.bracket && (champion(e.bracket) ? t('finished') : t('running')),
                )}
              </span>
            </span>
            <Quiet onClick={() => setOpen(e.id)}>{t('Open')}</Quiet>
          </div>
        ))}
      </div>
    </div>
  );
}

function Running({ event, reload, onBack, onEdit }: { event: CommunityEvent; reload: () => void; onBack: () => void; onEdit: () => void }) {
  const { can, act } = useStaff();
  const [asking, setAsking] = useState<'start' | 'delete' | null>(null);
  const run = <A extends AdminAction>(action: A, input: Omit<AdminInput<A>, 'id'>, done: string) => () => void act(action, { id: event.id, ...input } as AdminInput<A>, done).then(reload);
  const names = new Map(event.teams.map((team) => [team.id, team.name]));
  const winner = event.bracket && champion(event.bracket);
  return (
    <div className="stack" style={{ gap: '1.4rem' }}>
      <div className="row wrap between">
        <Quiet onClick={onBack}>
          <ArrowLeft size="1.05rem" className="turns" /> {t('Back')}
        </Quiet>
        {(can('startEvent') || can('saveEvent') || can('deleteEvent')) && (
          <span className="deeds-row">
            {can('startEvent') && event.signUp && !event.bracket && (
              <Quiet disabled={event.teams.length < 2} onClick={() => setAsking('start')}>
                {t('Close sign-up and start')}
              </Quiet>
            )}
            {can('saveEvent') && <Quiet onClick={onEdit}>{t('Edit')}</Quiet>}
            {can('deleteEvent') && (
              <Quiet danger onClick={() => setAsking('delete')}>
                {t('Delete')}
              </Quiet>
            )}
          </span>
        )}
      </div>
      <div>
        <h1>{event.title}</h1>
        <p className="soft">
          {facts(event.mode, dateText(event.startsAt))}
          {event.prize && `. ${t('Prize: {prize}', { prize: event.prize })}`}
          {event.prizeStars > 0 && `. ${t('Hard Stars for each winner: {n}', { n: bigNumber(event.prizeStars) })}`}
        </p>
        {winner && <p className="brand-text">{t('{name} won', { name: names.get(winner) ?? '' })}</p>}
      </div>
      {event.bracket && (
        <BracketView
          event={event}
          under={(round, index) => {
            const { teams, winner: decided } = event.bracket![round]![index]!;
            const playing = !!event.playing[`${round}:${index}`];
            if (playing || !teams[0] || !teams[1]) return null;
            return (
              <span className="deeds-row" style={{ background: 'none', padding: '.3rem 0' }}>
                {!decided && can('playEventMatch') && <Quiet onClick={run('playEventMatch', { round, index }, t('Both teams have been called'))}>{t('Play')}</Quiet>}
                {can('decideEventMatch') &&
                  teams
                    .filter((team): team is string => team !== null && team !== decided)
                    .map((teamId) => (
                      <Quiet key={teamId} onClick={run('decideEventMatch', { round, index, teamId }, t('Result saved'))}>
                        {t('{name} wins', { name: names.get(teamId) ?? '' })}
                      </Quiet>
                    ))}
              </span>
            );
          }}
        />
      )}
      {event.signUp && (
        <section>
          <h2>{t('Teams')}</h2>
          {event.teams.length === 0 && <p className="soft">{t('Nobody has signed up yet.')}</p>}
          <div className="list">
            {event.teams.map((team) => (
              <div className="row between" key={team.id} style={{ padding: '.45rem 0' }}>
                <span>{listText(team.players.map((p) => p.name))}</span>
                {!event.bracket && can('removeTeam') && (
                  <Quiet danger onClick={run('removeTeam', { teamId: team.id }, t('Team removed'))}>
                    {t('Remove')}
                  </Quiet>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
      {asking === 'start' && (
        <Ask
          title={t('Start {name}?', { name: event.title })}
          button={t('Start the event')}
          onSend={() => act('startEvent', { id: event.id }, t('The event has started'))}
          onClose={() => {
            setAsking(null);
            reload();
          }}
        >
          <p className="soft">
            {count(event.teams.length, 'Sign-up closes and {n} team goes into the bracket.', 'Sign-up closes and {n} teams go into the bracket.')} {t('You then start each match yourself.')}
          </p>
        </Ask>
      )}
      {asking === 'delete' && (
        <Ask
          title={t('Delete {name}?', { name: event.title })}
          button={t('Delete event')}
          danger
          onSend={() => act('deleteEvent', { id: event.id }, t('Event deleted'))}
          onClose={() => {
            setAsking(null);
            reload();
          }}
        >
          <p className="soft">{t('Its teams and results are deleted with it.')}</p>
        </Ask>
      )}
    </div>
  );
}

function Editor({ start, onDone }: { start: { id: string | null; event: EventInput }; onDone: () => void }) {
  const { act, can } = useStaff();
  const { id } = start;
  const [event, setEvent] = useState(start.event);
  const ranks = [{ value: 'any', label: t('Any') }, ...LEVELS.map((level) => ({ value: level as string, label: LEVEL_LABEL[level] }))];
  const rank = (value: string) => (value === 'any' ? null : (value as Level));
  const goodColor = /^(#[0-9a-f]{6})?$/i.test(event.color);
  const change = (part: Partial<EventInput>) => setEvent((old) => ({ ...old, ...part }));
  return (
    <div className="stack" style={{ gap: '1.2rem', maxWidth: '40rem' }}>
      <TextBox label={t('Title')} value={event.title} maxLength={60} onChange={(title) => change({ title })} />
      <LongText label={t('Description')} maxLength={600} value={event.description} onChange={(description) => change({ description })} />
      <div className="fields">
        <Choice label={t('Importance')} options={IMPORTANCE.map((value) => ({ value, label: t(IMPORTANT[value]) }))} value={event.importance} onChange={(importance) => change({ importance })} />
        <TextBox
          label={t('Color')}
          hint={goodColor ? t('Like #ff3b3b. Empty means the color of HARDPVP.') : t('A color looks like #ff3b3b')}
          value={event.color}
          maxLength={7}
          dir="ltr"
          onChange={(color) => change({ color: color.trim() })}
        />
      </div>
      <TextBox label={t('Link to a picture')} hint={t('It must start with https. Wide pictures look best.')} value={event.imageUrl} maxLength={500} dir="ltr" onChange={(imageUrl) => change({ imageUrl: imageUrl.trim() })} />
      <div className="fields">
        <Choice label={t('Mode')} options={MODES.map((mode) => ({ value: mode, label: mode }))} value={event.mode} onChange={(mode) => change({ mode })} />
        <TextBox type="datetime-local" label={t('Starts')} value={inputTime(event.startsAt)} onChange={(time) => change({ startsAt: new Date(time).getTime() || event.startsAt })} />
        <TextBox label={t('Prize')} hint={t('Players see this. HARDPVP does not hand it out by itself.')} value={event.prize} maxLength={120} onChange={(prize) => change({ prize })} />
        {can('giveStars') && (
          <NumberBox
            label={t('Hard Stars for each winner')}
            hint={t('HARDPVP gives them out by itself.')}
            min={0}
            max={100_000}
            value={event.prizeStars}
            onChange={(prizeStars) => change({ prizeStars })}
          />
        )}
      </div>
      <Toggle
        label={t('Teams can sign up in the app')}
        hint={t('They then play a knockout. Without this, the event is only a date.')}
        on={event.signUp}
        onChange={(signUp) => change({ signUp })}
      />
      {event.signUp && (
        <div className="fields">
          <Choice label={t('Lowest rank')} options={ranks} value={event.minRank ?? 'any'} onChange={(value) => change({ minRank: rank(value) })} />
          <Choice label={t('Highest rank')} options={ranks} value={event.maxRank ?? 'any'} onChange={(value) => change({ maxRank: rank(value) })} />
        </div>
      )}
      {event.signUp && <NumberBox label={t('Most teams')} style={{ maxWidth: '12rem' }} min={2} max={32} value={event.maxTeams} onChange={(maxTeams) => change({ maxTeams })} />}
      <Toggle label={t('Show to players')} on={event.published} onChange={(published) => change({ published })} />
      <div className="row">
        <Action disabled={event.title.trim().length < 3 || !goodColor} onClick={() => void act('saveEvent', { id, event }, t('Event saved')).then((ok) => ok && onDone())}>
          {t('Save event')}
        </Action>
        <Quiet onClick={onDone}>{t('Cancel')}</Quiet>
      </div>
    </div>
  );
}
