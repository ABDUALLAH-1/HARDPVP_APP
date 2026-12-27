import type { PlayerCard } from '@hardpvp/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { Parties } from '../src/services/parties.ts';

const card = (id: string) => ({ id }) as PlayerCard;
let now = 0;
let next = 0;
let parties: Parties;
/** Who had to stop searching. */
let stopped: string[];

beforeEach(() => {
  now = 1_000_000;
  stopped = [];
  parties = new Parties({
    now: () => now,
    blocks: () => false,
    newId: () => `party${++next}`,
    onChange: (ids, regrouped) => void (regrouped && stopped.push(...ids)),
  });
});
const invite = (from: string, to: string) => {
  parties.invite(from, to);
  return parties.of(from)!.id;
};

describe('parties', () => {
  it('leaves the Queue alone until someone joins', () => {
    const id = invite('a', 'b');
    parties.decline('b', id);
    invite('a', 'b');
    parties.kick('a', 'b');
    invite('a', 'b');
    now += 121_000;
    parties.tick();
    expect(stopped).toEqual([]);
    expect(parties.of('a')).toBeNull();

    parties.accept('b', invite('a', 'b'));
    expect(stopped.sort()).toEqual(['a', 'b']);
  });

  it('ends with its last member, and takes open invites with it', () => {
    const id = invite('a', 'b');
    parties.invite('a', 'c');
    parties.leave('a');
    expect(parties.invitesFor('b', card)).toEqual([]);
    expect(() => parties.accept('b', id)).toThrow(/no longer open/);
  });

  it('gives the party to the next member when the leader leaves', () => {
    parties.accept('b', invite('a', 'b'));
    parties.accept('c', invite('a', 'c'));
    parties.leave('a');
    expect(parties.of('b')).toMatchObject({ leaderId: 'b', members: ['b', 'c'] });
  });
});
