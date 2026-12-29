/** Count time between forward movements. A long pause or a background tab earns no reading time. */
export class ReadingVisit {
  private last: number | null = null;
  private previous = 0;
  private active = 0;
  private sent = false;
  seconds = Infinity;

  pause() {
    this.last = null;
  }

  advance(position: number, now = Date.now()) {
    if (this.sent || position === this.previous && this.last !== null) return false;
    const elapsed = this.last === null ? 0 : now - this.last;
    if (position > this.previous && elapsed > 0 && elapsed <= 60_000) this.active += elapsed;
    this.last = now;
    this.previous = position;
    this.sent = this.active >= this.seconds * 1000;
    return this.sent;
  }

  retry() {
    this.sent = false;
  }
}
