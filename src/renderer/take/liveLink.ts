// Which take-status events belong to the live take this renderer is running.
// The main process sends `stopped` only after the SDK has torn down, so a `stopped` (or a late
// `running`) from the previous session can arrive after a new take has begun. Until the new take's
// own `opening` arrives, those are ignored. Errors before opening are this start's own (no key,
// no camera, a bad key), so they always count.
import type { TakeStatus } from '../../shared/ipc';

export type LinkEvent = 'opening' | 'running' | 'stopped' | 'error' | 'ignore';

export class LiveLink {
  private counter = 0;
  private current: number | null = null;
  private opened = false;

  /** A new live take begins; returns its token. */
  begin(): number {
    this.current = ++this.counter;
    this.opened = false;
    return this.current;
  }

  /** The live take ended (kept, discarded, or failed). */
  end(): void {
    this.current = null;
    this.opened = false;
  }

  status(phase: TakeStatus['phase']): LinkEvent {
    if (phase === 'error') return 'error';
    if (this.current === null) return 'ignore';
    if (phase === 'opening') {
      this.opened = true;
      return 'opening';
    }
    return this.opened ? phase : 'ignore';
  }

  /** What to do when startTake() resolves for the take with this token. */
  afterStart(token: number, ok: boolean): 'keep' | 'discard' | 'stop' {
    if (this.current !== token) return ok ? 'stop' : 'keep'; // opened after we gave up on it: close it
    return ok ? 'keep' : 'discard';
  }
}
