import { INJECTOR, type Clicking, type Found, type Program, type Settings } from '@hardpvp/shared';
import type { PlayerDoc } from '../db/store.ts';
import type { PlayerRef } from '../erlc/client.ts';
import type { Devices } from './devices.ts';
import type { Files } from './files.ts';
import type { People } from './people.ts';
import type { Sanctions } from './sanctions.ts';

const DAY_MS = 86_400_000;
/** Long enough for a computer that sleeps or loses the connection for a while. */
const SILENT_MS = 15 * 60_000;

export interface CheatFindingsDeps {
  now: () => number;
  settings: () => Settings;
  people: People;
  files: Files;
  sanctions: Sanctions;
  devices: Devices;
  alert: (text: string) => void;
}

/** What points to cheating, and what follows from it: a Report, and for strong proof a Game Ban for good. */
export class CheatFindings {
  readonly #d: CheatFindingsDeps;
  /** When the app of everybody who should be asking last asked what to look for. */
  readonly #asked = new Map<string, number>();

  constructor(deps: CheatFindingsDeps) {
    this.#d = deps;
  }

  /** What the app looks for on this Player's computer. null means it does not look, which is so until they accepted the privacy policy. */
  programsFor(doc: PlayerDoc): Program[] | null {
    const { settings, people } = this.#d;
    return settings().antiCheat && !people.legalDue(doc) ? settings().programs : null;
  }
  /** The same for the app itself, which has to keep asking. */
  programsAsked(doc: PlayerDoc): Program[] | null {
    this.#asked.set(doc._id, this.#d.now());
    return this.programsFor(doc);
  }
  /** These are in the Game Server with the app open. One that stops asking was perhaps changed. */
  async expectAsking(docs: readonly PlayerDoc[]): Promise<void> {
    const now = this.#d.now();
    const expected = docs.filter((doc) => this.programsFor(doc)).map((doc) => doc._id);
    for (const id of this.#asked.keys()) if (!expected.includes(id)) this.#asked.delete(id);
    const silent = expected.filter((id) => {
      const since = this.#asked.get(id);
      if (since !== undefined && now - since < SILENT_MS) return false;
      this.#asked.set(id, now);
      return since !== undefined;
    });
    for (const id of silent) {
      const text = `The app has not asked what to look for in ${SILENT_MS / 60_000} minutes. It may have been changed.`;
      await this.#caught(id, `silent:${id}:${Math.floor(now / DAY_MS)}`, text, true);
    }
  }

  /** Clicks no hand can make. What the app calls so was never tried on many mice, so only owners decide whether it bans. */
  async clicks(doc: PlayerDoc, { clicks, perSecond, software }: Clicking): Promise<void> {
    if (!this.programsFor(doc)) return;
    const { now, settings, files } = this.#d;
    const text = software
      ? `A program clicked for them: ${clicks} clicks, up to ${perSecond} a second.`
      : `Their mouse clicked like a machine: ${clicks} clicks, up to ${perSecond} a second.`;
    // One ban at most. After staff lifted it there are only Reports, one a day.
    const once = `clicks:${doc._id}`;
    if (settings().clickBan && !(await files.known(once))) await this.#caught(doc._id, once, text, false);
    else await this.#caught(doc._id, `${once}:${Math.floor(now() / DAY_MS)}`, text, true);
  }

  async programs(doc: PlayerDoc, found: Found[]): Promise<void> {
    if (!this.programsFor(doc)) return;
    // What runs is the stronger proof, and only the first Report about a program is kept.
    for (const { program, file, running, before, hash } of [...found].sort((a, b) => Number(b.running) - Number(a.running) || Number(a.before) - Number(b.before))) {
      const known = this.#d.settings().programs.find((p) => p.name === program);
      if (!known && program !== INJECTOR) continue;
      const proof = hash ? `${file} (SHA-256 ${hash})` : file;
      const text = running
        ? `${program} was running on their computer: ${proof}`
        : before
          ? `${program} was opened on their computer before, and may be gone: ${proof}`
          : `${program} is on their computer: ${proof}`;
      // The trace of a program is no reason for a ban, and must not keep the program itself from being one.
      await this.#caught(doc._id, `program:${doc._id}:${program}${before ? ':before' : ''}`, text, before || (known?.reportOnly ?? false));
    }
  }

  async movedImpossibly(player: PlayerRef, times: number, minutes: number): Promise<void> {
    const text = `${times} moves faster than any car in ${minutes} minutes.`;
    const doc = await this.#d.people.byRoblox(player.id);
    if (doc) await this.#caught(doc._id, `moves:${doc._id}:${Math.floor(this.#d.now() / DAY_MS)}`, text, false);
    else this.#d.alert(`${player.name}: ${text}`);
  }

  /** The app says which computer it runs on. A Game Ban on the same one is worth a look, and never more than that. */
  async device(doc: PlayerDoc, code: string): Promise<void> {
    const { devices, files, people } = this.#d;
    await devices.seen(doc._id, code);
    if (people.isBanned(doc)) return;
    for (const banned of await devices.bannedOn(code, doc._id)) {
      await files.suspect(
        `second:${banned._id}:${banned.ban!.at}:${doc._id}`,
        'rules',
        'This player uses a computer that a banned player used. It can be a second account, or somebody from the same home.',
        [files.name(doc), files.name(banned)],
        null,
      );
    }
  }

  /** A Game Ban for good, and a Report so that staff look at it. Once they lifted it, the same finding never bans again. */
  async #caught(playerId: string, key: string, text: string, reportOnly: boolean): Promise<void> {
    const { people, files, sanctions } = this.#d;
    const doc = await people.must(playerId);
    if (people.isBanned(doc) || (await files.known(key))) return;
    // Staff are punished only by owners.
    if (!reportOnly && !people.isStaff(doc)) await sanctions.ban(doc, { hours: null, reason: 'Cheating', by: 'HARDPVP', byId: null, evidence: [] });
    await files.suspect(key, 'cheating', text, [files.name(doc)], null);
  }
}
