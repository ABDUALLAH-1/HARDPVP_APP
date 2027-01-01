import { barsPerTier, hardinetBars, type GameServerStatus, type Links } from '@hardpvp/shared';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Backend } from '../src/backend.ts';
import { createServer } from '../src/http/server.ts';
import type { Contact } from '../src/http/website/legal.ts';
import { deleteDataPage, legalPage, privacyPage, termsPage } from '../src/http/website/legal.ts';
import { homePage } from '../src/http/website/home.ts';

const links: Links = { website: 'https://hardpvp.example', discord: 'https://discord.gg/x?a=1&b=2', dashboard: null, discordApp: null, chat: false };
const noDiscord: Links = { ...links, discord: null };
const online: GameServerStatus = {
  state: 'online',
  name: 'HARDPVP',
  players: 23,
  maxPlayers: 40,
  waiting: 0,
  joinUrl: null,
  appPlayers: 0,
  liveMatches: 5,
  searching: [], queued: 1,
  queueOpen: true,
  serverOpen: true,
  updatedAt: 0,
};
const taken = (html: string) => html.match(/<i class="in">/g)?.length ?? 0;
const seats = (html: string) => html.match(/class="seats"[^>]*>(.*?)<\/div>/)?.[1]!.match(/<i/g)!.length ?? 0;

describe('the state of the server on the website', () => {
  it('shows a seat for every place, and who is playing', () => {
    const html = homePage(online, links);
    expect(html).toContain('The server is live');
    expect([taken(html), seats(html)]).toEqual([23, 40]);
    expect(html).toContain('<b>5</b>matches running');
    expect(html).toContain('<b>1</b>player searching');
  });

  it('says when it is full, and how many wait', () => {
    const html = homePage({ ...online, players: 40, waiting: 1 }, links);
    expect(html).toContain('The server is full');
    expect(html).toContain('1 player is waiting for a place.');
  });

  it('still has its places when it is empty and ER:LC does not say how many', () => {
    const html = homePage({ ...online, state: 'empty', players: 0, maxPlayers: 0, liveMatches: 0 }, links);
    expect(html).toContain('The server is open');
    expect(html).toContain('Find an opponent');
    expect([taken(html), seats(html)]).toEqual([0, 40]);
  });

  it('does not send anyone to a closed queue', () => {
    const html = homePage({ ...online, queueOpen: false }, links);
    expect(html).toContain('The queue is closed right now');
    expect(html).not.toContain('There is room for you');
  });

  it('tells starting apart from not reached', () => {
    expect(homePage({ ...online, state: 'connecting' }, links)).toContain('We are checking the server');
    for (const state of ['unreachable', 'unconfigured'] as const) {
      const html = homePage({ ...online, state }, links);
      expect(html).toContain('We cannot reach the server');
      expect(seats(html)).toBe(0);
    }
  });
});

describe('the way to Discord', () => {
  it('is on the page when there is an invite', () => {
    const html = homePage(online, links);
    expect(html).toContain('href="https://discord.gg/x?a=1&amp;b=2"');
    expect(html).toContain('id="discord"');
  });

  it('is nowhere without one, in any state', () => {
    for (const state of ['online', 'empty', 'unreachable', 'connecting'] as const) {
      const html = homePage({ ...online, state, players: state === 'online' ? 3 : 0 }, noDiscord);
      expect(html).not.toMatch(/class="go dc"|#discord|id="discord"|on Discord/i);
    }
  });
});

it('gives the climb the real ranks', () => {
  const { rungs } = JSON.parse(homePage(online, links).match(/id="climb-game">(.*?)<\/script>/)![1]!) as {
    rungs: { label: string; floor: number; size: number }[];
  };
  expect(rungs).toHaveLength(19);
  expect(rungs[0]).toMatchObject({ label: 'Bronze I', floor: 0, size: barsPerTier().bronze });
  expect(rungs.at(-1)).toMatchObject({ label: 'HARDINET', floor: hardinetBars() });
  rungs.slice(1).forEach((rung, i) => expect(rung.floor, rung.label).toBe(rungs[i]!.floor + rungs[i]!.size));
});

describe('the legal pages', () => {
  const pages = { legalPage, privacyPage, termsPage, deleteDataPage };
  const all = (contact: Contact) => Object.entries(pages).map(([name, page]) => [name, page(contact)] as const);

  it('cover the app and the bot, and lead to each other', () => {
    for (const [name, html] of all({ links })) {
      expect(html, name).toContain('RockHard Bot');
      expect(html, name).toContain('HARDPVP app');
      for (const path of ['/privacy', '/terms', '/delete-data']) expect(html, name).toContain(`href="${path}"`);
      const ids = [...html.matchAll(/ id="([\w-]+)"/g)].map((match) => match[1]);
      expect(new Set(ids).size, name).toBe(ids.length);
      for (const [, id] of html.matchAll(/href="#([\w-]+)"/g)) expect(ids, name).toContain(id);
    }
  });

  it('say how to reach us, with an email only when there is one', () => {
    for (const [name, html] of all({ links, email: 'help@hardpvp.example' })) {
      expect(html, name).toContain('href="mailto:help@hardpvp.example"');
      expect(html, name).toContain('href="https://discord.gg/x?a=1&amp;b=2"');
    }
    for (const [name, html] of all({ links: noDiscord })) {
      expect(html, name).not.toMatch(/mailto:|undefined|null/);
      expect(html, name).toContain('HARDPVP Discord server');
    }
  });
});

describe('the files of the website', () => {
  let app: FastifyInstance;
  beforeEach(async () => {
    app = await createServer({ config: { PUBLIC_URL: 'http://localhost' }, status: () => online, links, log: () => undefined } as unknown as Backend);
  });
  afterEach(() => app.close());

  it('are all there, may be kept for good, and do not use up what a visitor may ask', async () => {
    const page = await app.inject('/');
    expect(page.headers['content-type']).toContain('text/html');
    const urls = new Set(page.body.match(/\/site\/[\w.-]+\?v=\w+/g));
    expect(urls.size).toBeGreaterThan(25);
    for (let visit = 0; visit < 5; visit++) {
      for (const url of urls) {
        const file = await app.inject(url);
        expect(file.statusCode, url).toBe(200);
        expect(file.headers['cache-control']).toContain('immutable');
        expect(file.rawPayload.length).toBeGreaterThan(500);
      }
    }
    expect((await app.inject('/site/home.css')).headers['content-type']).toContain('text/css');
    expect((await app.inject('/')).statusCode).toBe(200);
  });

  it('come with the legal pages', async () => {
    for (const url of ['/legal', '/privacy', '/terms', '/delete-data']) {
      const page = await app.inject(url);
      expect(page.statusCode, url).toBe(200);
      expect(page.headers['content-type'], url).toContain('text/html');
    }
  });

  it('are only those files', async () => {
    for (const url of ['/site/', '/site/nothing.jpg', '/site/..%2fassets.ts', '/site/%2e%2e%2f%2e%2e%2fserver.ts'])
      expect((await app.inject(url)).statusCode, url).toBe(404);
  });
});
