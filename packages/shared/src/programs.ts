import { z } from 'zod';

/** What the app compares: small letters and digits, so "Auto-Clicker 3.0" and "autoclicker30" are the same. */
export const plainName = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Programs nearly everybody has. A word that is part of one of these would ban them all. */
const EVERYBODY = [
  'RobloxPlayerBeta', 'RobloxPlayerLauncher', 'RobloxPlayerInstaller', 'RobloxStudioBeta', 'Roblox Corporation', 'Bloxstrap', 'Fishstrap', 'Windows10Universal',
  'HARDPVP', 'Discord', 'Steam', 'steamwebhelper', 'EpicGamesLauncher', 'Google Chrome', 'msedge', 'msedgewebview2', 'firefox', 'opera', 'brave',
  'explorer', 'svchost', 'Microsoft Windows Operating System', 'NVIDIA', 'AMD Software', 'Razer Synapse', 'Logitech G HUB', 'lghub', 'SteelSeries GG',
  'obs64', 'Spotify', 'javaw', 'Minecraft Launcher', 'setup', 'installer', 'update', 'uninstall', 'launcher',
].map(plainName);

const word = z
  .string()
  .trim()
  .max(80)
  .refine((text) => plainName(text).length >= 4, 'A name needs at least 4 letters or digits.')
  .refine((text) => !EVERYBODY.some((name) => name.includes(plainName(text))), 'Nearly everybody has a program with that name.');

export const programSchema = z.object({
  name: z.string().trim().min(2).max(40),
  /** Parts of the file name, or of the name the maker wrote inside the file, which stays when the file is renamed. A SHA-256 names one exact file. */
  words: z.array(word).min(1).max(20),
  /** The whole name has to be the same. For names that are ordinary words. */
  exact: z.boolean().default(false),
  /** Only a Report, for a name that other programs may have too. */
  reportOnly: z.boolean().default(false),
});
export type Program = z.infer<typeof programSchema>;

/** Tools that run scripts inside Roblox keep these two folders side by side, whatever the tool is called. */
export const INJECTOR = 'Script injector';

const cheat = (name: string, words: string[], unsure = false): Program => ({ name, words, exact: unsure, reportOnly: unsure });
const FIRST_PROGRAMS: Program[] = [
  cheat('JJSploit', ['jjsploit']),
  cheat('Synapse', ['synapsez', 'synapsex', 'synapselauncher']),
  cheat('KRNL', ['krnlss', 'krnlbootstrapper']),
  cheat('OpiumWare', ['opiumware']),
  cheat('Solara', ['solarabootstrapper', 'solaraexecutor']),
  cheat('Wave', ['wavebootstrapper', 'waveexecutor']),
  // Nobody has checked yet that no other program has these names.
  cheat('Ronix', ['ronix'], true),
  cheat('Madium', ['madium'], true),
  cheat('Potassium', ['potassium'], true),
  cheat('Isaeva', ['isaeva'], true),
  cheat('Xeno', ['xeno'], true),
  cheat('Auto clicker', ['autoclick']),
  cheat('TinyTask', ['tinytask']),
];
/** Came after the first list. A server that saved its own list gets each of these once, and keeps it off when an owner deletes it. */
const LATER_PROGRAMS: Program[] = [
  cheat('Roblox cheat', [
    'robloxexecutor', 'robloxexploit', 'robloxinjector', 'robloxcheat', 'robloxhack', 'robloxaimbot', 'robloxesp', 'robloxexternal',
    'rblxexecutor', 'rblxexploit', 'rblxcheat', 'rblxhack', 'erlchack', 'erlccheat', 'erlcexploit', 'erlcscript',
  ]),
  cheat('Volt executor', ['voltexecutor', 'voltbootstrapper', 'voltbz']),
  cheat('Other executors', [
    'seliware', 'sirhurt', 'arceusx', 'trigonevo', 'dx9ware', 'fluxusexecutor', 'celeryexecutor', 'hydrogenexecutor',
    'evonexecutor', 'deltaexecutor', 'swiftexecutor', 'velocityexecutor', 'xenoexecutor', 'ronixexecutor', 'potassiumexecutor', 'madiumexecutor',
  ]),
  cheat('Volt', ['volt'], true),
  cheat('Executors with ordinary names', ['fluxus', 'nihon', 'nezur', 'zorara', 'bunni', 'volcano', 'matcha', 'severe', 'evon', 'velocity'], true),
  cheat('Mouse clicker', ['automouseclick', 'mouseautoclick', 'autoclicktyper', 'speedclicker', 'fastclicker', 'rapidclicker', 'clickermann']),
  // Many people have these for something else.
  { name: 'Cheat Engine', words: ['cheatengine'], exact: false, reportOnly: true },
  { name: 'Macro recorder', words: ['macrorecorder', 'minimousemacro', 'macrocreator', 'mouserecorder', 'jitbit'], exact: false, reportOnly: true },
];
export const START_PROGRAMS: Program[] = [...FIRST_PROGRAMS, ...LATER_PROGRAMS];
/** The list a server saved, with what came later. `version` is the one it was saved with. */
export const PROGRAMS_VERSION = 2;
export const withLater = (saved: Program[], version: number): Program[] =>
  version >= PROGRAMS_VERSION ? saved : [...saved, ...LATER_PROGRAMS.filter((p) => !saved.some(({ name }) => name === p.name))].slice(0, 200);

/** One thing the app found on a computer. */
export const foundSchema = z.object({
  program: z.string().max(40),
  /** Where, from the folder the app looked in. Never the name of the Windows account. */
  file: z.string().max(300),
  running: z.boolean(),
  /** Windows remembers that it was opened once. It may be gone since. */
  before: z.boolean().default(false),
  hash: z.string().regex(/^[0-9a-f]{64}$/).nullable(),
});
export type Found = z.infer<typeof foundSchema>;

/** Clicks no hand can make, whatever makes them. */
export const clickingSchema = z.object({
  clicks: z.number().int().min(1).max(10_000),
  perSecond: z.number().int().min(0).max(10_000),
  /** Made by a program, and not by a mouse that repeats clicks itself. */
  software: z.boolean(),
});
export type Clicking = z.infer<typeof clickingSchema>;

/** Goes up with an important change of the terms or the privacy policy. Then everybody accepts them again. */
export const LEGAL_VERSION = 2;
