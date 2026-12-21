import { addInterval, IDLE_MS, MEANINGFUL_MS, type StudyMode, type StudySession } from './studyProgress.ts';
import type { CourseLink } from './courses.ts';

// One clock owns the active route. Sampling gaps caused by sleep or suspension are discarded.
export class StudyClock {
  private run: StudySession | null = null;
  private last = 0;
  private input = 0;
  private elapsed = 0;
  private completed = false;
  private save: (session: StudySession) => void = () => {};

  setSaver(save: (session: StudySession) => void): void {
    this.save = save;
  }

  activity(mode: StudyMode, now: number, course?: CourseLink): void {
    if (this.run && this.run.mode !== mode) this.finish(now);
    if (!this.run) {
      this.run = { id: globalThis.crypto.randomUUID(), mode, endedAt: now, days: [], meaningful: false, course };
      this.last = now;
      this.elapsed = 0;
      this.completed = false;
    }
    this.input = now;
  }

  tick(now: number): void {
    if (!this.run) return;
    const end = Math.min(now, this.input + IDLE_MS);
    const delta = end - this.last;
    if (delta > 0 && now - this.last <= 2500) {
      addInterval(this.run.days, this.last, end);
      this.elapsed += delta;
      this.run.endedAt = end;
    }
    this.last = now;
    if (now >= this.input + IDLE_MS) this.finish(now, false, false);
  }

  checkpoint(): void {
    if (this.run?.days.length) {
      this.save({ ...this.run, days: this.run.days.map((day) => ({ ...day })) });
    }
  }

  // A successful study action makes the current session meaningful when it ends.
  complete(now: number): void {
    this.tick(now);
    if (!this.run) return;
    this.completed = true;
    this.checkpoint();
  }

  finish(now: number, completed = false, advance = true): void {
    if (!this.run) return;
    if (advance) this.tick(now);
    if (!this.run) return;
    this.run.meaningful = this.elapsed >= MEANINGFUL_MS || ((completed || this.completed) && this.elapsed > 0);
    this.checkpoint();
    this.run = null;
    this.elapsed = 0;
    this.completed = false;
  }
}
