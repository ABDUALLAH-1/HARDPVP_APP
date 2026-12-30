import type { Access, AdminAction, AdminInput, AdminOverview, AdminQuery, AdminResult, AdminView, AdminViewResults } from '@hardpvp/shared';
import { createContext, useContext } from 'react';
import { useLoad, type Loaded } from '../useLoad.ts';

/** What the panel needs from the place it is shown in. The app asks the backend itself, the dashboard goes through the bot. */
export interface StaffHost {
  access: Access;
  /** The Roblox account of whoever is looking, for "where I am standing". */
  robloxId: string | null;
  see: <V extends AdminView>(view: V, query?: AdminQuery<V>) => Promise<AdminViewResults[V]>;
  run: <A extends AdminAction>(action: A, input: AdminInput<A>) => Promise<AdminResult<A>>;
  notify: (tone: 'good' | 'bad', title: string) => void;
  /** Opens a link in the browser. */
  openLink: (url: string) => void;
  /** Opens the page everyone can see about a player. Only the app has one. */
  openProfile?: (playerId: string) => void;
}

export interface Staff {
  host: StaffHost;
  data: AdminOverview;
  can: (right: Access[number]) => boolean;
  /** Runs a staff action, says how it went and refreshes the screen. */
  act: <A extends AdminAction>(action: A, input: AdminInput<A>, done?: string) => Promise<boolean>;
  openFile: (playerId: string) => void;
}

export const StaffContext = createContext<Staff | null>(null);
export function useStaff(): Staff {
  const staff = useContext(StaffContext);
  if (!staff) throw new Error('This belongs inside the staff panel');
  return staff;
}

/** One of the backend's staff views, kept up to date while it is on screen. */
export function useView<V extends AdminView>(view: V, query?: AdminQuery<V>, everyMs?: number): Loaded<AdminViewResults[V]> {
  const { host } = useStaff();
  return useLoad(`${view} ${JSON.stringify(query ?? {})}`, () => host.see(view, query), everyMs);
}
