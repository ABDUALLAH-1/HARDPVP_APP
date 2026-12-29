import type { PlayerCard } from '@hardpvp/shared';
import { Empty, Person, Presence, Quiet, TextBox, t, useLoad, useSettled } from '@hardpvp/ui';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { api } from '../net/api.ts';
import { live } from '../net/live.ts';
import { attempt, openProfile, useApp } from '../state.ts';
import { ChallengeButton, Challenges } from '../ui/Challenges.tsx';
import { PrivateInvites } from '../ui/PrivateMatch.tsx';

export function Friends() {
  const { friends, invites, privateInvites, challenges, me } = useApp();
  const [text, setText] = useState('');
  const query = useSettled(text.trim(), 250);
  const found = useLoad(query, async () =>
    query ? (await api.get<{ players: PlayerCard[] }>(`/v1/players?q=${encodeURIComponent(query)}`)).players : [],
  );
  const known = new Set([...friends.blocked, ...friends.friends, ...friends.sent, ...friends.received].map((p) => p.id));

  return (
    <div className="page">
      <div className="row between">
        <h1>{t('Friends')}</h1>
        <TextBox
          style={{ width: '22rem' }}
          icon={<Search size="1.1rem" />}
          placeholder={t('Find a player by name or ID')}
          name={t('Find a player by name or ID')}
          value={text}
          onChange={setText}
        />
      </div>
      {query ? (
        <div className="scroll">
          {found.data?.length === 0 && (
            <Empty title={t('No player called "{name}"', { name: query })}>
              <span>{t('They need to have signed in to HARDPVP and linked Roblox.')}</span>
            </Empty>
          )}
          <div className="list">
            {found.data?.map((p) => (
              <Person
                key={p.id}
                player={p}
                onOpen={() => openProfile(p.id)}
                end={
                  !known.has(p.id) &&
                  p.id !== me?.id && (
                    <Quiet onClick={() => void attempt(live.ask({ t: 'friend.add', playerId: p.id }), t('Request sent to {name}', { name: p.name }))}>{t('Add friend')}</Quiet>
                  )
                }
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="scroll halves">
          <section>
            {friends.friends.length === 0 && (
              <Empty title={t('No friends yet')}>
                <span>{t('Search for a player above, or open a profile after a match and add them.')}</span>
              </Empty>
            )}
            <div className="list">
              {friends.friends.map((f) => (
                <Person
                  key={f.id}
                  player={f}
                  detail={<Presence state={f.presence} />}
                  onOpen={() => openProfile(f.id)}
                  end={
                    f.presence !== 'offline' && (
                      <span className="row" style={{ gap: '.35rem' }}>
                        <ChallengeButton player={f} presence={f.presence} />
                        <Quiet onClick={() => void attempt(live.ask({ t: 'party.invite', playerId: f.id }), t('Invited {name}', { name: f.name }))}>{t('Invite')}</Quiet>
                      </span>
                    )
                  }
                />
              ))}
            </div>
          </section>
          <section className="stack" style={{ gap: '1.5rem' }}>
            <PrivateInvites />
            <Challenges />
            <Invites />
            {friends.received.length > 0 && (
              <div>
                <h2>{t('Friend requests')}</h2>
                <div className="list">
                  {friends.received.map((p) => (
                    <Person
                      key={p.id}
                      player={p}
                      onOpen={() => openProfile(p.id)}
                      end={
                        <span className="row" style={{ gap: '.35rem' }}>
                          <Quiet onClick={() => void attempt(live.ask({ t: 'friend.accept', playerId: p.id }))}>{t('Accept')}</Quiet>
                          <Quiet bare onClick={() => void attempt(live.ask({ t: 'friend.remove', playerId: p.id }))}>
                            {t('Decline')}
                          </Quiet>
                        </span>
                      }
                    />
                  ))}
                </div>
              </div>
            )}
            {friends.sent.length > 0 && (
              <div>
                <h2>{t('Waiting for an answer')}</h2>
                <div className="list">
                  {friends.sent.map((p) => (
                    <Person
                      key={p.id}
                      player={p}
                      onOpen={() => openProfile(p.id)}
                      end={
                        <Quiet bare onClick={() => void attempt(live.ask({ t: 'friend.remove', playerId: p.id }))}>
                          {t('Take back')}
                        </Quiet>
                      }
                    />
                  ))}
                </div>
              </div>
            )}
            {friends.blocked.length > 0 && (
              <div>
                <h2>{t('Blocked players')}</h2>
                <div className="list">
                  {friends.blocked.map((p) => (
                    <Person
                      key={p.id}
                      player={p}
                      onOpen={() => openProfile(p.id)}
                      end={<Quiet onClick={() => void attempt(live.ask({ t: 'player.block', playerId: p.id, on: false }), t('{name} is not blocked any more', { name: p.name }))}>{t('Unblock')}</Quiet>}
                    />
                  ))}
                </div>
              </div>
            )}
            {invites.length + privateInvites.length + friends.received.length + friends.sent.length + challenges.received.length === 0 && !challenges.sent && (
              <p className="faint">{t('Party invites, challenges and friend requests show up here.')}</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export function Invites() {
  const invites = useApp((s) => s.invites);
  if (invites.length === 0) return null;
  return (
    <div>
      <h2>{t('Party invites')}</h2>
      <div className="list">
        {invites.map((i) => (
          <Person
            key={i.partyId}
            player={i.from}
            onOpen={() => openProfile(i.from.id)}
            end={
              <span className="row" style={{ gap: '.35rem' }}>
                <Quiet onClick={() => void attempt(live.ask({ t: 'party.accept', partyId: i.partyId }), t('You joined the party'))}>{t('Join')}</Quiet>
                <Quiet bare onClick={() => void attempt(live.ask({ t: 'party.decline', partyId: i.partyId }))}>
                  {t('Decline')}
                </Quiet>
              </span>
            }
          />
        ))}
      </div>
    </div>
  );
}
