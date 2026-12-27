import { teleportTarget, type Position } from '@hardpvp/shared';

/** Roblox usernames are 3 to 20 letters, digits or underscores, so they can never carry a second command. */
const safeName = (name: string): string => {
  if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) throw new Error(`Not a Roblox username: ${name}`);
  return name;
};
const names = (list: readonly string[]): string => list.map(safeName).join(',');
const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, 200);

/** Gives full health by loading the character again. The project owner chose it over :heal. */
export const refresh = (players: readonly string[]): string => `:refresh ${names(players)}`;
export const teleport = (players: readonly string[], to: Position): string =>
  `:tpc ${names(players)} ${teleportTarget(to)}`;
export const kick = (player: string, reason: string): string => `:kick ${safeName(player)} ${oneLine(reason)}`;
export const message = (text: string): string => `:m ${oneLine(text)}`;
export const privateMessage = (player: string, text: string): string => `:pm ${safeName(player)} ${oneLine(text)}`;

export interface Traveller {
  name: string;
  to: Position;
}

/** The fewest commands that refresh these players. */
export function refreshPlan(players: readonly string[], multiTarget: boolean): string[] {
  if (players.length === 0) return [];
  return multiTarget ? [refresh(players)] : players.map((player) => refresh([player]));
}

/** The fewest commands that move these players. Together they all land on the first one's spot. */
export function teleportPlan(travellers: readonly Traveller[], multiTarget: boolean): string[] {
  const first = travellers[0];
  if (!first) return [];
  if (multiTarget) return [teleport(travellers.map((t) => t.name), first.to)];
  return travellers.map((t) => teleport([t.name], t.to));
}
