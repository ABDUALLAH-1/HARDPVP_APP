import type { PlayerCard } from '@hardpvp/shared';
import { TextInput } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { IconSearch } from '@tabler/icons-react';
import { useState } from 'react';
import { api } from '../net/api.ts';
import { live } from '../net/live.ts';
import { attempt, openProfile, useApp } from '../state.ts';
import { Empty, Person, Presence, Quiet } from '../ui/bits.tsx';
import { useLoad } from '../ui/useLoad.ts';

export function Friends() {
  const { friends, invites, me } = useApp();
  const [text, setText] = useState('');
  const [query] = useDebouncedValue(text.trim(), 250);
  const found = useLoad(query, async () =>
    query ? (await api.get<{ players: PlayerCard[] }>(`/v1/players?q=${encodeURIComponent(query)}`)).players : [],
  );
  const known = new Set([...friends.friends, ...friends.sent, ...friends.received].map((p) => p.id));

  return (
    <div className="page">
      <div className="row between">
        <h1>Friends</h1>
        <TextInput
          style={{ width: '22rem' }}
          leftSection={<IconSearch size="1.1rem" />}
          placeholder="Find a player by name or number"
          aria-label="Find a player by name or number"
          value={text}
          onChange={(e) => setText(e.currentTarget.value)}
        />
      </div>
      {query ? (
        <div className="scroll">
          {found.data?.length === 0 && (
            <Empty title={`No player called "${query}"`}>
              <span>They need to have signed in to HARDPVP and linked Roblox.</span>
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
                    <Quiet onClick={() => void attempt(live.ask({ t: 'friend.add', playerId: p.id }), `Request sent to ${p.name}`)}>Add friend</Quiet>
                  )
                }
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="scroll" style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: '2.4rem', alignItems: 'start' }}>
          <section>
            {friends.friends.length === 0 && (
              <Empty title="No friends yet">
                <span>Search for a player above, or open someone's profile after a match and add them.</span>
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
                      <Quiet onClick={() => void attempt(live.ask({ t: 'party.invite', playerId: f.id }), `Invited ${f.name}`)}>Invite</Quiet>
                    )
                  }
                />
              ))}
            </div>
          </section>
          <section className="stack" style={{ gap: '1.5rem' }}>
            <Invites />
            {friends.received.length > 0 && (
              <div>
                <h2>Friend requests</h2>
                <div className="list">
                  {friends.received.map((p) => (
                    <Person
                      key={p.id}
                      player={p}
                      onOpen={() => openProfile(p.id)}
                      end={
                        <span className="row" style={{ gap: '.35rem' }}>
                          <Quiet onClick={() => void attempt(live.ask({ t: 'friend.accept', playerId: p.id }))}>Accept</Quiet>
                          <Quiet bare onClick={() => void attempt(live.ask({ t: 'friend.remove', playerId: p.id }))}>
                            Decline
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
                <h2>Waiting for an answer</h2>
                <div className="list">
                  {friends.sent.map((p) => (
                    <Person
                      key={p.id}
                      player={p}
                      onOpen={() => openProfile(p.id)}
                      end={
                        <Quiet bare onClick={() => void attempt(live.ask({ t: 'friend.remove', playerId: p.id }))}>
                          Take back
                        </Quiet>
                      }
                    />
                  ))}
                </div>
              </div>
            )}
            {invites.length + friends.received.length + friends.sent.length === 0 && (
              <p className="faint">Party invites and friend requests show up here.</p>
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
      <h2>Party invites</h2>
      <div className="list">
        {invites.map((i) => (
          <Person
            key={i.partyId}
            player={i.from}
            onOpen={() => openProfile(i.from.id)}
            end={
              <span className="row" style={{ gap: '.35rem' }}>
                <Quiet onClick={() => void attempt(live.ask({ t: 'party.accept', partyId: i.partyId }), 'You joined the party')}>Join</Quiet>
                <Quiet bare onClick={() => void attempt(live.ask({ t: 'party.decline', partyId: i.partyId }))}>
                  Decline
                </Quiet>
              </span>
            }
          />
        ))}
      </div>
    </div>
  );
}
