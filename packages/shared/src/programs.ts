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
export const START_PROGRAMS: Program[] = [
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

/** One thing the app found on a computer. */
export const foundSchema = z.object({
  program: z.string().max(40),
  /** Where, from the folder the app looked in. Never the name of the Windows account. */
  file: z.string().max(300),
  running: z.boolean(),
  hash: z.string().regex(/^[0-9a-f]{64}$/).nullable(),
});
export type Found = z.infer<typeof foundSchema>;

/** Goes up with an important change of the terms or the privacy policy. Then everybody accepts them again. */
export const LEGAL_VERSION = 1;
