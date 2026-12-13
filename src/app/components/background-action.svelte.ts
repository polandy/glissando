/** Runs a button's async action; a rejection is kept so the sheet shows it with "Try again". */
export class BackgroundAction {
  #last: (() => Promise<void>) | null = null;
  failed = $state(false);

  constructor(private readonly log: (error: unknown) => void) {}

  run(action: () => Promise<void>): void {
    this.#last = action;
    this.failed = false;
    // A sync throw (a violated precondition) is a failure too.
    Promise.resolve()
      .then(action)
      .catch((error: unknown) => {
        this.log(error);
        this.failed = true;
      });
  }

  retry(): void {
    if (this.#last !== null) this.run(this.#last);
  }
}
