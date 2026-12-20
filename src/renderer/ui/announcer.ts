// One polite live region. It speaks only when the announcement changes, and at most once a second.
// A message held back by that limit is flushed by a timer, because the render loop may have stopped.
import { setText } from './dom';

const GAP_MS = 1000;

export class Announcer {
  private spoken = '';
  private pending: string | null = null;
  private lastAt = -Infinity;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly el: Node, private readonly clock: () => number = () => performance.now()) {}

  say(text: string, now: number): void {
    this.pending = text !== this.spoken ? text : null;
    if (this.pending === null) return;
    if (now - this.lastAt >= GAP_MS) this.flush(now);
    else if (this.timer === null) this.timer = setTimeout(() => { this.timer = null; this.flush(this.clock()); }, GAP_MS - (now - this.lastAt));
  }

  private flush(now: number): void {
    if (this.pending === null) return;
    this.spoken = this.pending;
    this.pending = null;
    this.lastAt = now;
    setText(this.el, this.spoken);
  }
}
