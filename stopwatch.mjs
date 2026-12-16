export const formatPair = value => String(value).padStart(2, '0');

export function formatTime(hundredths) {
  const minutes = formatPair(Math.floor(hundredths / 6000));
  const seconds = formatPair(Math.floor(hundredths / 100) % 60);
  return `${minutes}:${seconds}.${formatPair(hundredths % 100)}`;
}

export function parseTargets(input) {
  const values = input.trim().split(/[\s,]+/);
  if (values.length > 32 || values.some(value => !/^\d{1,2}$/.test(value))) {
    throw new Error('Enter 1 to 32 numbers from 00 to 99.');
  }
  return values.map(Number);
}

export class Stopwatch {
  startedAt = null;
  base = 0;
  lapCount = 0;
  queue = [];
  trigger = 'both';

  get running() {
    return this.startedAt !== null;
  }

  elapsed(now) {
    if (!this.running) return this.base;
    return this.base + Math.max(0, Math.floor((now - this.startedAt) / 10));
  }

  start(now) {
    if (!this.running) this.startedAt = now;
  }

  arm(values, trigger) {
    this.queue = [...values];
    this.trigger = trigger;
  }

  mark(event, now) {
    if (!this.running) return null;
    const measured = this.elapsed(now);
    const target = this.trigger === 'both' || this.trigger === event ? this.queue.shift() : undefined;
    // Pick the first matching hundredth at or after the measured time.
    const elapsed = target === undefined ? measured : measured + (target - measured % 100 + 100) % 100;

    if (event === 'stop') {
      this.startedAt = null;
      this.base = elapsed;
    } else {
      this.lapCount += 1;
      // Retain sub-hundredth progress so ordinary laps do not introduce drift.
      this.base += elapsed - measured;
    }
    return elapsed;
  }

  reset() {
    this.startedAt = null;
    this.base = 0;
    this.lapCount = 0;
  }
}
