import test from 'node:test';
import assert from 'node:assert/strict';
import {
  actualMinutes, applySlots, emptyPlanner, fallbackSlots, parsePlanner, planningContext,
  recommendations, validDate, validateSlots, weekDates,
} from '../src/services/planner.ts';
import { emptyProgress } from '../src/services/studyProgress.ts';
import { newCard } from '../src/services/flashcards.ts';
import { PlannerRequestSchema, PlannerResponseSchema } from '../server/src/validation.ts';

const today = '2026-12-21';
const course = { id: 'c', name: 'Biology', description: '', color: '#123456', status: 'active',
  subjects: [{ id: 's', name: 'Cells', description: '', topics: [
    { id: 't', name: 'Mitosis', material: '', completed: false },
    { id: 'done', name: 'DNA', material: '', completed: true },
  ] }] };
const flash = { version: 1, decks: [{ id: 'd', name: 'Cells', description: '',
  course: { courseId: 'c', subjectId: 's' }, cards: [newCard('Q', 'A', new Date(2026, 11, 21))] }], sessions: [] };
const quiz = { id: 'q', quizTitle: 'Cell division', scorePercent: 40, completedAt: '2026-12-20T12:00:00Z',
  course: { courseId: 'c', subjectId: 's' } };

test('local weeks, dates, and recorded minutes', () => {
  assert.deepEqual(weekDates('2026-12-27'), ['2026-12-21', '2026-12-22', '2026-12-23',
    '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']);
  assert.equal(validDate('2026-02-30'), false);
  const p = emptyProgress();
  p.sessions.push({ id: 's', mode: 'chat', endedAt: 1, meaningful: true,
    days: [{ date: today, milliseconds: 90000 }, { date: '2026-12-28', milliseconds: 60000 }] });
  assert.equal(actualMinutes(p, weekDates(today)), 1.5);
});

test('recommendations use real quiz records, due cards, priorities and unfinished topics', () => {
  const progress = emptyProgress();
  const planner = { ...emptyPlanner(), goals: [{ courseId: 'c', priority: 'high', deadline: '2026-12-24' }] };
  assert.equal(recommendations([course], flash, [quiz], progress, planner, today).length, 2);
  progress.quizzes = [{ id: 'q', score: 40 }];
  const items = recommendations([course], flash, [quiz], progress, planner, today);
  assert.deepEqual(new Set(items.map((x) => x.kind)), new Set(['flashcards', 'quiz', 'topic']));
  assert.equal(items.find((x) => x.kind === 'topic').deadline, '2026-12-24');
  const tasks = applySlots([], items, [{ id: items[0].id, date: today }]);
  planner.tasks = [{ ...tasks[0], status: 'completed' }];
  assert.equal(recommendations([course], flash, [quiz], progress, planner, today).some((x) => x.id === items[0].id), false);
});

test('plans enforce capacity, deadlines, unique candidates and preserve manually moved tasks', () => {
  const candidates = [
    { id: 'a', title: 'A', minutes: 25, priority: 'high', kind: 'topic', deadline: today },
    { id: 'b', title: 'B', minutes: 25, priority: 'normal', kind: 'quiz' },
  ];
  const dates = [today, '2026-12-22'];
  const capacity = { [today]: 25, '2026-12-22': 25 };
  assert.equal(validateSlots([{ id: 'a', date: dates[1] }], candidates, dates, capacity, 50), null);
  assert.equal(validateSlots([{ id: 'a', date: today }, { id: 'b', date: today }], candidates, dates, capacity, 50), null);
  assert.equal(validateSlots([{ id: 'a', date: today }, { id: 'a', date: today }], candidates, dates, capacity, 50), null);
  assert.equal(validateSlots([{ id: 'unknown', date: today }], candidates, dates, capacity, 50), null);
  const slots = fallbackSlots(candidates, dates, capacity, 50);
  assert.deepEqual(validateSlots(slots, candidates, dates, capacity, 50), slots);
  const tasks = applySlots([], candidates, slots);
  const planner = { ...emptyPlanner(), tasks: [{ ...tasks[0], manual: true }, tasks[1]] };
  const context = planningContext(planner, emptyProgress(), today, 60);
  assert.equal(context.retained.length, 1);
  assert.equal(context.capacity[today], 35);
});

test('planner storage and API schemas handle invalid data', () => {
  assert.deepEqual(parsePlanner('{broken'), emptyPlanner());
  assert.deepEqual(parsePlanner('{"version":99}'), emptyPlanner());
  const lib = parsePlanner(JSON.stringify({ version: 1, weeklyMinutes: -1, goals: [null], tasks: [null] }));
  assert.deepEqual(lib, emptyPlanner());
  const request = { candidates: [], dates: [today], capacity: { [today]: 30 }, remaining: 30, recent: [] };
  assert.equal(PlannerRequestSchema.safeParse(request).success, true);
  assert.equal(PlannerRequestSchema.safeParse({ ...request, remaining: -1 }).success, false);
  assert.equal(PlannerResponseSchema.safeParse({ slots: [{ id: 'a', date: 'bad' }] }).success, false);
});
