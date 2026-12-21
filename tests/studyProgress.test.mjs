import test from 'node:test';
import assert from 'node:assert/strict';
import { StudyClock } from '../src/services/studyClock.ts';
import {
  addInterval, deriveProgress, emptyProgress, IDLE_MS, localDate, parseProgress,
} from '../src/services/studyProgress.ts';

test('clock excludes idle time and resumes without overlap', () => {
  const saved = [];
  const clock = new StudyClock();
  clock.setSaver((session) => saved.push(session));
  const start = new Date(2026, 4, 4, 10).getTime();
  clock.activity('chat', start);
  for (let t = 1000; t <= IDLE_MS + 5000; t += 1000) clock.tick(start + t);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].days[0].milliseconds, IDLE_MS);
  assert.equal(saved[0].meaningful, true);
  clock.activity('quiz', start + 120000);
  clock.activity('quiz', start + 120000);
  clock.tick(start + 121000);
  clock.finish(start + 121000, true);
  assert.equal(saved.length, 2);
  assert.equal(saved[1].days[0].milliseconds, 1000);
  assert.equal(saved[1].mode, 'quiz');
});

test('pause and suspended clock gaps do not count', () => {
  const saved = [];
  const clock = new StudyClock();
  clock.setSaver((session) => saved.push(session));
  const start = new Date(2026, 4, 4, 10).getTime();
  clock.activity('summarizer', start);
  clock.tick(start + 1000);
  clock.finish(start + 1000);
  clock.tick(start + 30000);
  clock.activity('summarizer', start + 40000);
  clock.tick(start + 50000);
  clock.tick(start + 51000);
  clock.finish(start + 51000, true);
  assert.equal(saved[0].days[0].milliseconds, 1000);
  assert.equal(saved[0].meaningful, false);
  assert.equal(saved[1].days[0].milliseconds, 1000);
  assert.equal(saved[1].meaningful, true);
});

test('checkpoints do not count toward streaks until the session ends', () => {
  const saved = new Map();
  const clock = new StudyClock();
  clock.setSaver((session) => saved.set(session.id, session));
  const start = new Date(2026, 4, 4, 10).getTime();
  clock.activity('quiz', start);
  for (let t = 1000; t <= 35000; t += 1000) clock.tick(start + t);
  clock.checkpoint();
  assert.equal([...saved.values()][0].meaningful, false);
  clock.finish(start + 35000);
  assert.equal(saved.size, 1);
  assert.equal([...saved.values()][0].meaningful, true);
});

test('completed actions keep counting reading time until the session ends', () => {
  const saved = new Map();
  const clock = new StudyClock();
  clock.setSaver((session) => saved.set(session.id, session));
  const start = new Date(2026, 4, 4, 10).getTime();
  clock.activity('summarizer', start);
  clock.complete(start + 1000);
  clock.tick(start + 2000);
  clock.finish(start + 3000);
  assert.equal(saved.size, 1);
  assert.equal([...saved.values()][0].days[0].milliseconds, 3000);
  assert.equal([...saved.values()][0].meaningful, true);
});

test('local midnight, current week, streak and quiz averages', () => {
  const days = [];
  const midnight = new Date(2026, 4, 5).getTime();
  addInterval(days, midnight - 30000, midnight + 30000);
  assert.equal(days.length, 2);
  assert.deepEqual(days.map((d) => d.milliseconds), [30000, 30000]);
  const progress = emptyProgress();
  progress.sessions.push({ id: 'a', mode: 'quiz', endedAt: midnight + 30000, days, meaningful: true });
  progress.quizzes.push({ id: 'q1', score: 80 }, { id: 'q2', score: 100 });
  const stats = deriveProgress(progress, new Date(2026, 4, 5, 12));
  assert.equal(stats.streakDays, 2);
  assert.equal(stats.todayMinutes, 0.5);
  assert.equal(stats.totalMinutes, 1);
  assert.equal(stats.weeklyHours[0], 0.5 / 60);
  assert.equal(stats.weeklyHours[1], 0.5 / 60);
  assert.equal(stats.averageQuizScore, 90);
  assert.equal(deriveProgress(progress, new Date(2026, 4, 6)).streakDays, 2);
  assert.equal(deriveProgress(progress, new Date(2026, 4, 7)).streakDays, 0);
  assert.equal(localDate(midnight), '2026-05-05');
});

test('storage round trip, corrupt and outdated data', () => {
  const progress = emptyProgress();
  progress.quizzes.push({ id: 'q', score: 75 });
  assert.deepEqual(parseProgress(JSON.stringify(progress)), progress);
  assert.deepEqual(parseProgress('{broken'), emptyProgress());
  assert.deepEqual(parseProgress('{"version":0,"sessions":[]}'), emptyProgress());
  assert.deepEqual(parseProgress('{"version":1,"sessions":[null],"quizzes":[{"id":"bad","score":999}]}'), emptyProgress());
});
