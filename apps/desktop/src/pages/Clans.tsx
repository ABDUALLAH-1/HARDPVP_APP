import { type AppArgs, type AppPath, clanPrice, memberOff, rules, type ClanCard, type ClanView, type ClansPage, type PlayerCard } from '@hardpvp/shared';
import { Action, Ask, Empty, Person, Presence, Quiet, TextBox, bigNumber, count, facts, t, useLoad, useSettled } from '@hardpvp/ui';
import { Swords } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../net/api.ts';
import { attempt, openProfile, useApp } from '../state.ts';
import { StarAmount } from '../ui/stars.tsx';
import { AskForWar, ClanWars } from './ClanWars.tsx';

export type Step = Extract<AppPath<'POST'>, `/v1/clan/${string}`> extends `/v1/clan/${infer Name}` ? Name : never;
type StepBody<S extends Step> = AppArgs<`POST /v1/clan/${S}`> extends { body: infer Body } ? Body : Record<string, never>;
export type Take = <S extends Step>(step: S, body: StepBody<S>, done: string) => Promise<boolean>;

export function Clans() {
  const { data, error, reload } = useLoad('clans', () => api.get('/v1/clans'), 15_000);
  const news = useApp((s) => s.clanNews);
  // The first load is already on its way when the page opens.
  const seen = useRef(news);
  useEffect(() => {
    if (seen.current !== news) reload();
    seen.current = news;
  });
  const [open, setOpen] = useState<string | null>(null);
  const [against, setAgainst] = useState<ClanCard | null>(null);
  const me = useApp((s) => s.me);
  const take: Take = async (step, body, done) => {
    const ok = await attempt(api.post(`/v1/clan/${step}`, { body } as never), done);
    if (ok) reload();
    return ok;
  };
  if (!data) {
    return (
      <div className="page">
        <h1>{t('Gangs')}</h1>
        {error && (
          <Empty title={t('Gangs did not load')}>
            <span>{error}</span>
            <Quiet onClick={reload}>{t('Try again')}</Quiet>
          </Empty>
        )}
      </div>
    );
  }
  return (
    <div className="page">
      <h1>{t('Gangs')}</h1>
      <div className="scroll halves">
        <section>
          <h2>{t('Leaderboard')}</h2>
          <p className="soft">
            {t('A ranked win gives your gang {win} point, and {more} when somebody from another gang was on the other side.', { win: rules.clanWin, more: rules.clanWinOverClan })}
          </p>
          {data.clans.length === 0 && (
            <Empty title={t('No gangs yet')}>
              <span>{t('Make the first one.')}</span>
            </Empty>
          )}
          <div className="list">
            {data.clans.map((clan) => (
              <ClanRow
                key={clan.id}
                clan={clan}
                own={clan.id === data.mine?.id}
                open={open === clan.id}
                onOpen={() => setOpen(open === clan.id ? null : clan.id)}
                onWar={data.mine && data.mine.leaderId === me?.id && clan.id !== data.mine.id ? () => setAgainst(clan) : null}
              />
            ))}
          </div>
        </section>
        <section className="stack" style={{ gap: '1.5rem' }}>
          {data.invites.length > 0 && (
            <div>
              <h2>{t('Gang invites')}</h2>
              <div className="list">
                {data.invites.map((clan) => (
                  <div className="row" key={clan.id} style={{ padding: '.6rem .4rem' }}>
                    <ClanName clan={clan} />
                    <Quiet disabled={!!data.mine} onClick={() => void take('accept', { clanId: clan.id }, t('You joined {name}', { name: clan.name }))}>
                      {t('Join')}
                    </Quiet>
                    <Quiet bare onClick={() => void take('decline', { clanId: clan.id }, t('Invite declined'))}>
                      {t('Decline')}
                    </Quiet>
                  </div>
                ))}
              </div>
            </div>
          )}
          {data.mine && <ClanWars wars={data.wars} clan={data.mine} take={take} />}
          {data.mine ? <OwnClan clan={data.mine} take={take} /> : <NewClan onMade={reload} />}
        </section>
      </div>
      {against && <AskForWar clan={against} take={take} onClose={() => setAgainst(null)} />}
    </div>
  );
}

const standing = (clan: ClanCard): string =>
  facts(count(clan.members, '{n} member', '{n} members'), count(clan.points, '{n} point', '{n} points'), count(clan.wins, '{n} win', '{n} wins'));

function ClanName({ clan }: { clan: ClanCard }) {
  return (
    <span className="grow">
      <strong style={{ display: 'block' }}>
        <bdi>
          [{clan.tag}] {clan.name}
        </bdi>
      </strong>
      <span className="soft num">{standing(clan)}</span>
    </span>
  );
}

function ClanRow({ clan, own, open, onOpen, onWar }: { clan: ClanCard; own: boolean; open: boolean; onOpen: () => void; onWar: (() => void) | null }) {
  return (
    <div>
      <button type="button" className="row gang" aria-expanded={open} onClick={onOpen}>
        <span className="score num" style={{ minWidth: '2.2rem' }}>
          {clan.place}
        </span>
        <ClanName clan={clan} />
        {own && <span className="tag">{t('Your gang')}</span>}
      </button>
      {open && onWar && (
        <Quiet style={{ marginInlineStart: '3rem' }} onClick={onWar}>
          <Swords size="1.1rem" /> {t('Challenge to a gang war')}
        </Quiet>
      )}
      {open && <Members id={clan.id} />}
    </div>
  );
}

function Members({ id }: { id: string }) {
  const { data, error } = useLoad(id, async () => (await api.get('/v1/clans/:id', { params: { id } })).clan);
  if (!data) return <p className="soft">{error ?? t('Loading')}</p>;
  return (
    <div className="list" style={{ paddingInlineStart: '3rem' }}>
      {data.players.map((p) => (
        <Person dressed key={p.id} player={p} detail={p.id === data.leaderId ? t('Leader') : undefined} onOpen={() => openProfile(p.id)} />
      ))}
    </div>
  );
}

function OwnClan({ clan, take }: { clan: ClanView; take: Take }) {
  const me = useApp((s) => s.me)!;
  const [asking, setAsking] = useState<{ step: 'kick' | 'lead'; player: PlayerCard } | { step: 'leave' } | null>(null);
  const leads = clan.leaderId === me.id;
  const alone = clan.players.length === 1;
  const close = () => setAsking(null);
  return (
    <div className="stack">
      <div className="row between">
        <h2>
          <bdi>
            [{clan.tag}] {clan.name}
          </bdi>
        </h2>
        <Quiet bare onClick={() => setAsking({ step: 'leave' })}>
          {alone ? t('Close gang') : t('Leave')}
        </Quiet>
      </div>
      <p className="soft num">{facts(t('Place {n}', { n: clan.place }), standing(clan))}</p>
      <div className="list">
        {clan.players.map((p) => (
          <Person
            dressed
            key={p.id}
            player={p}
            onOpen={() => openProfile(p.id)}
            detail={p.id === clan.leaderId ? t('Leader') : <Presence state={p.presence} />}
            end={
              leads &&
              p.id !== me.id && (
                <span className="row" style={{ gap: '.35rem' }}>
                  <Quiet bare onClick={() => setAsking({ step: 'lead', player: p })}>
                    {t('Make leader')}
                  </Quiet>
                  <Quiet bare onClick={() => setAsking({ step: 'kick', player: p })}>
                    {t('Remove')}
                  </Quiet>
                </span>
              )
            }
          />
        ))}
      </div>
      {clan.invited.length > 0 && (
        <div>
          <h3>{t('Invited')}</h3>
          <div className="list">
            {clan.invited.map((p) => (
              <Person
                key={p.id}
                player={p}
                onOpen={() => openProfile(p.id)}
                end={
                  <Quiet bare onClick={() => void take('kick', { playerId: p.id }, t('Invite taken back'))}>
                    {t('Take back')}
                  </Quiet>
                }
              />
            ))}
          </div>
        </div>
      )}
      {leads && clan.players.length + clan.invited.length < rules.clanSize && <InviteToClan clan={clan} take={take} />}
      {asking?.step === 'leave' && (
        <Ask
          title={alone ? t('Close {name}?', { name: clan.name }) : t('Leave {name}?', { name: clan.name })}
          button={alone ? t('Close gang') : t('Leave gang')}
          danger
          onSend={() => take('leave', {}, alone ? t('Gang closed') : t('You left the gang'))}
          onClose={close}
        >
          <p className="soft">
            {alone
              ? t('You are the only member, so the gang and its points are gone for good.')
              : leads
                ? t('Somebody else in the gang becomes the leader.')
                : t('You need a new invite to come back.')}
          </p>
        </Ask>
      )}
      {asking?.step === 'kick' && (
        <Ask
          title={t('Remove {name} from the gang?', { name: asking.player.name })}
          button={t('Remove')}
          danger
          onSend={() => take('kick', { playerId: asking.player.id }, t('Removed {name}', { name: asking.player.name }))}
          onClose={close}
        />
      )}
      {asking?.step === 'lead' && (
        <Ask
          title={t('Make {name} the leader?', { name: asking.player.name })}
          button={t('Make leader')}
          onSend={() => take('lead', { playerId: asking.player.id }, t('{name} leads the gang now', { name: asking.player.name }))}
          onClose={close}
        >
          <p className="soft">{t('You stay in the gang as a member.')}</p>
        </Ask>
      )}
    </div>
  );
}

function InviteToClan({ clan, take }: { clan: ClanView; take: Take }) {
  const [text, setText] = useState('');
  const query = useSettled(text.trim(), 250);
  const found = useLoad(query, async () =>
    query ? (await api.get('/v1/players', { query: { q: query } })).players : [],
  );
  const inside = new Set([...clan.players, ...clan.invited].map((p) => p.id));
  return (
    <div className="stack" style={{ gap: '.5rem' }}>
      <TextBox label={t('Invite a player')} placeholder={t('Find a player by name or ID')} value={text} onChange={setText} />
      <div className="list">
        {found.data
          ?.filter((p) => !inside.has(p.id))
          .slice(0, 6)
          .map((p) => (
            <Person
              key={p.id}
              player={p}
              onOpen={() => openProfile(p.id)}
              end={<Quiet onClick={() => void take('invite', { playerId: p.id }, t('Invited {name}', { name: p.name }))}>{t('Invite')}</Quiet>}
            />
          ))}
      </div>
    </div>
  );
}

/** On the page of Clans and in the Store. */
export function NewClan({ onMade }: { onMade: () => void }) {
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [busy, setBusy] = useState(false);
  const balance = useApp((s) => s.me?.stars.balance ?? 0);
  const price = clanPrice(Date.now(), memberOff(useApp((s) => s.me?.wardrobe?.member?.tier)));
  const missing = Math.max(0, price - balance);
  return (
    <form
      className="stack"
      style={{ justifyItems: 'start' }}
      onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        void attempt(api.post('/v1/clans', { body: { name, tag, price } }), t('Your gang is ready')).then((ok) => {
          setBusy(false);
          if (ok) onMade();
        });
      }}
    >
      <h2>{t('Make a gang')}</h2>
      <p className="soft">{t('Up to {n} players. The tag shows in front of your name.', { n: rules.clanSize })}</p>
      <TextBox label={t('Name')} value={name} maxLength={24} onChange={setName} />
      <TextBox
        label={t('Tag')}
        hint={t('2 to 5 English letters or digits')}
        value={tag}
        maxLength={5}
        dir="ltr"
        onChange={(text) => setTag(text.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
      />
      {price > 0 && (
        <div>
          <StarAmount amount={price} />
          <p className="soft">
            {missing > 0 ? t('You need {n} more Hard Stars.', { n: bigNumber(missing) }) : t('They are not given back when the gang closes.')}
          </p>
        </div>
      )}
      <Action size="small" type="submit" disabled={busy || missing > 0 || name.trim().length < 3 || tag.length < 2}>
        {t('Make gang')}
      </Action>
    </form>
  );
}
