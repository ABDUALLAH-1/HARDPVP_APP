import { language } from '@hardpvp/ui';
import { platform } from '../platform.ts';
import { API_URL, getToken } from './api.ts';
import { Connection } from './connection.ts';

/** This window's live connection to the backend. */
export const live = new Connection(
  () => new WebSocket(`${API_URL.replace(/^http/, 'ws')}/ws`),
  () => {
    const token = getToken();
    return token ? { token, surface: platform.surface, language: language() } : null;
  },
);
