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
