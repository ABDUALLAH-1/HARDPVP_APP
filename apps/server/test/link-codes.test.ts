import { describe, expect, it } from 'vitest';
import { ErlcError } from '../src/erlc/client.ts';
import { CommandQueue } from '../src/erlc/command-queue.ts';
import { LinkCodes } from '../src/services/link-codes.ts';
import { Clock } from './clock.ts';

function setup(send: (command: string) => Promise<string> = async () => 'Success') {
  const clock = new Clock();
  const sent: string[] = [];
  const commands = new CommandQueue({ now: clock.now, send: (c) => (sent.push(c), send(c)) });
  const taken = new Set<string>();
  const player = (id: string, name: string) => ({ id, name, team: '', permission: '', location: null });
  const here = [player('1', 'Alpha'), player('2', 'Alphabet')];
  const late = [player('3', 'Latecomer')];
  const codes = new LinkCodes({
    now: clock.now,
    commands,
    players: () => here,
    refresh: async () => void here.push(...late.splice(0)),
    isTaken: async (id) => taken.has(id),
    chat: () => false,
    wait: () => clock.run(100, () => commands.tick()),
  });
  const code = () => / (\d{4})$/.exec(sent.at(-1)!)![1]!;
  return { clock, codes, sent, taken, code };
}

describe('link codes', () => {
  it('goes to exactly the named player', async () => {
    const { codes, sent, code } = setup();
    await codes.begin('me', 'alpha');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatch(/^:pm Alpha YOUR CODE : \d{4}$/);
    expect(codes.isLinking('1')).toBe(true);
    expect(codes.finish('me', code())).toEqual({ id: '1', username: 'Alpha' });
    expect(codes.isLinking('1')).toBe(false);
  });

  it('finds a player who joined a moment ago', async () => {
    const { codes, sent } = setup();
    await codes.begin('me', 'Latecomer');
    expect(sent[0]).toMatch(/^:pm Latecomer /);
    await expect(codes.begin('other', 'Nobody')).rejects.toThrow('not in the server');
  });

  it('is worthless to anyone else and after too many guesses', async () => {
    const { codes, code } = setup();
    await codes.begin('me', 'Alpha');
    expect(() => codes.finish('thief', code())).toThrow('expired');
    for (let i = 0; i < 2; i++) expect(() => codes.finish('me', '0000')).toThrow('not the code');
    expect(() => codes.finish('me', '0000')).toThrow('Ask for a new one');
    expect(() => codes.finish('me', code())).toThrow('expired');
  });

  it('may be typed with the rest of the message', async () => {
    const { codes, code } = setup();
    await codes.begin('me', 'Alpha');
    expect(codes.finish('me', `your code : ${code()} `).id).toBe('1');
  });

  it('runs out after ten minutes', async () => {
    const { clock, codes, code } = setup();
    await codes.begin('me', 'Alpha');
    clock.time += 11 * 60_000;
    expect(() => codes.finish('me', code())).toThrow('expired');
  });

  it('cannot be used to pester a player', async () => {
    const { clock, codes, sent } = setup();
    for (const who of ['a', 'b', 'c', 'd']) {
      await codes.begin(who, 'Alpha');
      clock.time += 60_000;
    }
    await expect(codes.begin('e', 'Alpha')).rejects.toThrow('too many codes');
    expect(sent).toHaveLength(4);
  });

  it('says so when the account is taken or the message is refused', async () => {
    const refused = setup(async () => {
      throw new ErlcError('refused', 'The message you are trying to send is prohibited');
    });
    await expect(refused.codes.begin('me', 'Alpha')).rejects.toThrow('did not deliver');
    const { codes, taken, sent } = setup();
    taken.add('1');
    await expect(codes.begin('me', 'Alpha')).rejects.toThrow('already linked');
    expect(sent).toEqual([]);
  });
});
