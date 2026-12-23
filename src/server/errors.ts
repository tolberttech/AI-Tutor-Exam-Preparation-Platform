/** An error whose message is safe and useful to show to the user. */
export class UserError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
    this.name = "UserError";
  }
}
/** The user has used up a plan allowance; the UI offers an upgrade. */
export class LimitError extends UserError {
  constructor(message: string) {
    super(message, 402);
    this.name = "LimitError";
  }
}
