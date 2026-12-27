/** Something the player can understand and act on. Anything else is a bug and is hidden from them. */
export class UserError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = 'UserError';
    this.code = code;
    this.status = status;
  }
}

/** Why a Match that was arranged for certain Players did not start. */
export const whyDropped = (declined: string[]): string =>
  declined.length > 0 ? `${declined.join(' and ')} did not accept.` : 'There was no free map, or someone was busy or left.';
