import type { Access } from '@hardpvp/shared';
import { mark } from '../texts.ts';

type Rights = readonly Access[number][];
/**
 * Every page of the panel, the rights that open it (one is enough), and its address in the dashboard. The first menu is
 * for watching over players and matches. What changes the game for everybody is in the second one.
 */
export const STAFF_TABS = [
  { menu: 'staff', id: 'live', label: mark('Live'), rights: ['live'] },
  { menu: 'staff', id: 'players', label: mark('Players'), rights: ['players'] },
  { menu: 'staff', id: 'reports', label: mark('Reports'), rights: ['reports'] },
  { menu: 'staff', id: 'community', label: mark('Community'), rights: ['events', 'clans'] },
  { menu: 'staff', id: 'team', label: mark('Staff Team'), rights: ['team'] },
  { menu: 'staff', id: 'log', label: mark('Log'), rights: ['log'] },
  { menu: 'settings', id: 'game', label: mark('Game'), rights: ['settings'] },
  { menu: 'settings', id: 'server', label: mark('Game server'), rights: ['settings'] },
  { menu: 'settings', id: 'anti-cheat', label: mark('Anti-cheat and auto clickers'), rights: ['settings'] },
  { menu: 'settings', id: 'team-rules', label: mark('Staff and Discord'), rights: ['settings'] },
  { menu: 'settings', id: 'matchmaking', label: mark('Matchmaking and ranks'), rights: ['settings'] },
  { menu: 'settings', id: 'fight-rules', label: mark('Fight rules'), rights: ['owner'] },
  { menu: 'settings', id: 'maps', label: mark('Maps'), rights: ['maps'] },
  { menu: 'settings', id: 'shop', label: mark('Store settings'), rights: ['shop'] },
  { menu: 'settings', id: 'check', label: mark('Setup check'), rights: ['teleportCheck'] },
  { menu: 'settings', id: 'access', label: mark('Access'), rights: ['owner'] },
] as const satisfies readonly { menu: string; id: string; label: string; rights: Rights }[];
export type StaffTab = (typeof STAFF_TABS)[number]['id'];
export type StaffMenu = (typeof STAFF_TABS)[number]['menu'];
/** Whether somebody with this access can open the page. */
export const opens = (access: Access, tab: StaffTab): boolean => {
  const rights: Rights = STAFF_TABS.find(({ id }) => id === tab)!.rights;
  return rights.some((right) => access.includes(right));
};
/** The pages somebody with this access can open. */
export const staffTabs = (access: Access, menu?: StaffMenu) => STAFF_TABS.filter((tab) => (!menu || tab.menu === menu) && opens(access, tab.id));
