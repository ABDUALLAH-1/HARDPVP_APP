export interface SetupItem {
  key: string;
  kind: 'role' | 'text' | 'voice';
  name: string;
  category?: string;
  /** The channel or role in the server that fits, or null when it is missing. */
  foundId: string | null;
}

/**
 * What Setup does with each item: what staff picked, else the one it found, else make it.
 * A channel or role that staff picked for one item is no longer used for another by itself.
 */
export function setupChoices(
  items: SetupItem[],
  changes: Record<string, string>,
  ranBefore: boolean
): Record<string, string> {
  const pickedElsewhere = new Set(Object.values(changes));
  return Object.fromEntries(
    items.map((item) => {
      const change = changes[item.key];
      if (change) return [item.key, change];
      if (item.foundId && !pickedElsewhere.has(item.foundId)) return [item.key, item.foundId];
      // After the first run, something missing was left out or deleted on purpose.
      return [item.key, ranBefore ? 'skip' : 'make'];
    })
  );
}
