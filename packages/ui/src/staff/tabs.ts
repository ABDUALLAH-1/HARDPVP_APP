import type { Role } from '@hardpvp/shared';
import { mark } from '../texts.ts';

/** Every page of the panel, the lowest Staff Role that sees it, and its address in the dashboard. */
export const STAFF_TABS = [
  { id: 'live', label: mark('Live'), role: 'helper' },
  { id: 'players', label: mark('Players'), role: 'helper' },
  { id: 'reports', label: mark('Reports'), role: 'helper' },
  { id: 'events', label: mark('Events'), role: 'helper' },
  { id: 'clans', label: mark('Clans'), role: 'helper' },
  { id: 'log', label: mark('Log'), role: 'moderator' },
  { id: 'maps', label: mark('Maps'), role: 'admin' },
  { id: 'rules', label: mark('Rules'), role: 'admin' },
  { id: 'check', label: mark('Setup check'), role: 'admin' },
] as const satisfies readonly { id: string; label: string; role: Role }[];
export type StaffTab = (typeof STAFF_TABS)[number]['id'];
