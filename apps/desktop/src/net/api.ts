import type { AppArgs, AppPath, AppReply, AppRoute } from '@hardpvp/shared';
import { language, mark, t } from '@hardpvp/ui';
import { platform, type Obstacle } from '../platform.ts';

export const API_URL: string = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:20049';

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

let token: string | null = null;
let onSignedOut = (): void => {};
export const setToken = (value: string | null): void => void (token = value);
export const getToken = (): string | null => token;
export const whenSignedOut = (handler: () => void): void => void (onSignedOut = handler);

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  const file = body instanceof Blob;
  try {
    response = await fetch(API_URL + path, {
      method,
      headers: {
        'accept-language': language(),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { 'content-type': file ? body.type : 'application/json' }),
      },
      body: body === undefined ? null : file ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(file || path.includes('teleportCheck') ? 180_000 : 15_000),
    });
  } catch (error) {
    if ((error as Error).name === 'TimeoutError') throw new ApiError(0, 'slow', t('HARDPVP took too long to answer. Try again.'));
    throw new ApiError(0, 'offline', t('HARDPVP cannot be reached. Check your connection and try again.'));
  }
  const data = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
  if (response.ok) return data as T;
  if (response.status === 401 && token) onSignedOut();
  throw new ApiError(response.status, data?.code ?? 'error', data?.message ?? t('Something went wrong. Try again.'));
}

/** What a request is given besides its path: nothing may be left out that the backend needs. */
type Args<K extends AppRoute> = object extends AppArgs<K> ? [args?: AppArgs<K>] : [args: AppArgs<K>];
interface Given {
  params?: Record<string, string>;
  query?: Record<string, string | undefined>;
  body?: unknown;
}
const call = <K extends AppRoute>(method: string, path: string, [args]: Args<K>): Promise<AppReply<K>> => {
  const { params = {}, query = {}, body } = (args ?? {}) as Given;
  const filled = path.replace(/:(\w+)/g, (_, name: string) => encodeURIComponent(params[name]!));
  const narrowed = new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => entry[1] !== undefined)).toString();
  return request(method, narrowed ? `${filled}?${narrowed}` : filled, method === 'GET' ? undefined : (body ?? {}));
};

export const api = {
  get: <P extends AppPath<'GET'>>(path: P, ...args: Args<`GET ${P}` & AppRoute>) => call<`GET ${P}` & AppRoute>('GET', path, args),
  post: <P extends AppPath<'POST'>>(path: P, ...args: Args<`POST ${P}` & AppRoute>) => call<`POST ${P}` & AppRoute>('POST', path, args),
  patch: <P extends AppPath<'PATCH'>>(path: P, ...args: Args<`PATCH ${P}` & AppRoute>) => call<`PATCH ${P}` & AppRoute>('PATCH', path, args),
  /** A picture, sent as it is. */
  upload: (file: Blob) => request<{ ok: true }>('POST', '/v1/banner', file),
  /** A staff view. */
  see: <T>(view: string, query?: Record<string, string>) => request<T>('GET', `/v1/admin/see/${view}?${new URLSearchParams(query)}`),
  /** A staff action. */
  staff: <T = unknown>(action: string, body: unknown) => request<T>('POST', `/v1/admin/do/${action}`, body),
};

const OBSTACLES: Record<Obstacle, string> = {
  address: mark('This computer cannot find HARDPVP on the internet. Check your connection, turn off your VPN if you use one, and try again.'),
  slow: mark('Your connection to HARDPVP is too slow or gets stuck. Turn off your VPN if you use one, and try again.'),
  secure: mark('The secure connection to HARDPVP is refused. Check that the date and time of this computer are right, then your antivirus or VPN.'),
  blocked: mark('Something stops the connection to HARDPVP. Check your internet, then your firewall, antivirus or VPN.'),
  answers: mark('HARDPVP is online, but this window cannot reach it. Restart the app. If that does not help, check your antivirus or firewall.'),
};

/** For moments when a player waits for the answer: tries once more, and says what is in the way if that fails too. */
export async function insist<T>(ask: () => Promise<T>): Promise<T> {
  const offline = (error: unknown) => error instanceof ApiError && error.code === 'offline';
  try {
    return await ask();
  } catch (error) {
    if (!offline(error)) throw error;
  }
  await new Promise((resolve) => setTimeout(resolve, 1_500));
  try {
    return await ask();
  } catch (error) {
    if (!offline(error)) throw error;
    const obstacle = await platform.whyOffline(`${API_URL}/health`).catch(() => null);
    throw obstacle ? new ApiError(0, 'offline', t(OBSTACLES[obstacle])) : error;
  }
}
