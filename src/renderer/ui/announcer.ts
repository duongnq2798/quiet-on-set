// One polite live region. It speaks only when the announcement changes, and at most once a second.
import { byId, setText } from './dom';

export class Announcer {
  private readonly el = byId('announcer');
  private spoken = '';
  private pending: string | null = null;
  private lastAt = -Infinity;

  say(text: string, now: number): void {
    this.pending = text !== this.spoken ? text : null;
    if (this.pending !== null && now - this.lastAt >= 1000) {
      this.spoken = this.pending;
      this.pending = null;
      this.lastAt = now;
      setText(this.el, this.spoken);
    }
  }
}
