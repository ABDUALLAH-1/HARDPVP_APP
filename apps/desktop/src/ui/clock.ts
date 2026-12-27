import { useTime } from '@hardpvp/ui';
import { live } from '../net/live.ts';
import { usePreferences } from '../preferences.ts';

const serverTime = () => live.now();
/** The time on the server, which everything in a Match is measured by. Low-performance mode looks at it less often. */
export const useNow = (everyMs = 250): number => {
  const { light } = usePreferences();
  return useTime(light ? Math.max(everyMs, 500) : everyMs, serverTime);
};
