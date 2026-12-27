import type { Access } from '@hardpvp/shared';
import { mark } from '../texts.ts';

/** Every page of the panel, the right that opens it, and its address in the dashboard. */
export const STAFF_TABS = [
  { id: 'live', label: mark('Live'), right: 'live' },
  { id: 'players', label: mark('Players'), right: 'players' },
  { id: 'reports', label: mark('Reports'), right: 'reports' },
  { id: 'events', label: mark('Events'), right: 'events' },
  { id: 'clans', label: mark('Clans'), right: 'clans' },
  { id: 'shop', label: mark('Shop'), right: 'shop' },
  { id: 'log', label: mark('Log'), right: 'log' },
  { id: 'maps', label: mark('Maps'), right: 'maps' },
  { id: 'rules', label: mark('Rules'), right: 'settings' },
  { id: 'check', label: mark('Setup check'), right: 'teleportCheck' },
  { id: 'access', label: mark('Access'), right: 'owner' },
] as const satisfies readonly { id: string; label: string; right: Access[number] }[];
export type StaffTab = (typeof STAFF_TABS)[number]['id'];
/** The pages somebody with this access can open. */
export const staffTabs = (access: Access) => STAFF_TABS.filter((tab) => access.includes(tab.right));
