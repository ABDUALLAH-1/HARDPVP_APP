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
  try {
    response = await fetch(API_URL + path, {
      method,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? null : JSON.stringify(body),
      signal: AbortSignal.timeout(path.includes('teleportCheck') ? 180_000 : 15_000),
    });
  } catch {
    throw new ApiError(0, 'offline', 'HARDPVP cannot be reached. Check your connection and try again.');
  }
  const data = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
  if (response.ok) return data as T;
  if (response.status === 401 && token) onSignedOut();
  throw new ApiError(response.status, data?.code ?? 'error', data?.message ?? 'Something went wrong. Try again.');
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body: unknown = {}) => request<T>('POST', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  /** A staff action. */
  staff: <T = unknown>(action: string, body: unknown) => request<T>('POST', `/v1/admin/do/${action}`, body),
};
