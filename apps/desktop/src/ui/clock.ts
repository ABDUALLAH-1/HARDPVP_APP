import { useTime } from '@hardpvp/ui';
import { live } from '../net/live.ts';

const serverTime = () => live.now();
/** The time on the server, which everything in a Match is measured by. */
export const useNow = (everyMs = 250): number => useTime(everyMs, serverTime);
