import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Course, CourseLink } from '../../services/courses.ts';
import type { FlashLibrary } from '../../services/flashcards.ts';
import { dateAfter } from '../../services/flashcards.ts';
import type { StudyProgress } from '../../services/studyProgress.ts';
import { useLocalToday } from '../../hooks/useLocalToday.ts';
import type { QuizAttempt } from '../../types/study.ts';
import {
  actualMinutes, applySlots, fallbackSlots, planningContext, recommendations, validDate, validateSlots, weekDates,
  type Goal, type Planner, type PlanTask, type Priority,
} from '../../services/planner.ts';
import { generatePlan } from '../../services/plannerApi.ts';
import { CoursePicker } from '../courses/CoursePicker.tsx';
import { Button } from '../ui/Button.tsx';
import { Modal } from '../ui/Modal.tsx';
import { ProgressBar } from '../ui/ProgressBar.tsx';

export function PlannerPage({ planner, update, courses, flashcards, quizzes, progress, daily, setDaily,
  storageError, onStart }: {
  planner: Planner; update: (fn: (p: Planner) => Planner) => void; courses: Course[];
  flashcards: FlashLibrary; quizzes: QuizAttempt[]; progress: StudyProgress; daily: number;
  setDaily: (n: number) => void; storageError: boolean; onStart: (task: PlanTask) => void;
}) {
  const today = useLocalToday();
  const week = weekDates(today);
  const [view, setView] = useState<'daily' | 'weekly'>('daily');
  const [weekOffset, setWeekOffset] = useState(0);
  const shownWeek = weekDates(dateAfter(week[0], weekOffset * 7));
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [dailyDraft, setDailyDraft] = useState(daily);
  const [weeklyDraft, setWeeklyDraft] = useState(planner.weeklyMinutes);
  const [goalsDraft, setGoalsDraft] = useState<Goal[]>([]);
  const [goalLink, setGoalLink] = useState<CourseLink | null>(null);
  const [goalPriority, setGoalPriority] = useState<Priority>('normal');
  const [deadline, setDeadline] = useState('');
  const [editing, setEditing] = useState<PlanTask | 'new' | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(today);
  const [minutes, setMinutes] = useState(25);
  const [priority, setPriority] = useState<Priority>('normal');
  const [taskLink, setTaskLink] = useState<CourseLink | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const nameFor = (link?: CourseLink) => {
    const c = courses.find((x) => x.id === link?.courseId);
    return c ? c.name + (c.subjects.find((s) => s.id === link?.subjectId) ? ' · ' + c.subjects.find((s) => s.id === link?.subjectId)?.name : '') : 'General study';
  };
  function openGoals() {
    setDailyDraft(daily); setWeeklyDraft(planner.weeklyMinutes); setGoalsDraft([...planner.goals]);
    setGoalLink(null); setDeadline(''); setGoalPriority('normal'); setGoalsOpen(true);
  }
  function addGoal() {
    if (!goalLink || (deadline && !validDate(deadline))) return;
    setGoalsDraft((prev) => [...prev.filter((g) => g.courseId !== goalLink.courseId || g.subjectId !== goalLink.subjectId),
      { ...goalLink, priority: goalPriority, deadline: deadline || undefined }]);
    setGoalLink(null); setDeadline(''); setGoalPriority('normal');
  }
  function openTask(task: PlanTask | 'new') {
    setEditing(task); setTitle(task === 'new' ? '' : task.title); setDate(task === 'new' ? today : task.date);
    setMinutes(task === 'new' ? 25 : task.minutes); setPriority(task === 'new' ? 'normal' : task.priority);
    setTaskLink(task === 'new' ? null : task.course ?? null);
  }
  function saveTask(e: FormEvent) {
    e.preventDefault();
    if (!editing || !title.trim() || !validDate(date)) return;
    const id = editing === 'new' ? crypto.randomUUID() : editing.id;
    const task: PlanTask = { id, source: editing === 'new' ? 'custom:' + id : editing.source,
      title: title.trim(), date, minutes, priority, course: taskLink ?? undefined,
      status: editing === 'new' ? 'pending' : editing.status,
      kind: editing === 'new' ? 'custom' : editing.kind, manual: true };
    update((p) => ({ ...p, tasks: [...p.tasks.filter((t) => t.id !== id), task] }));
    setEditing(null);
  }
  function status(id: string, value: PlanTask['status']) {
    update((p) => ({ ...p, tasks: p.tasks.map((t) => t.id === id ? { ...t, status: value } : t) }));
  }
  async function regenerate() {
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    const context = planningContext(planner, progress, today, daily);
    const retainedSources = new Set(context.retained.map((t) => t.source));
    const candidates = recommendations(courses, flashcards, quizzes, progress, planner, today)
      .filter((c) => !retainedSources.has(c.id));
    if (!candidates.length || !context.remaining) { setMessage('No new tasks fit your current goals and available material.'); return; }
    setBusy(true); setMessage('');
    let slots = null;
    let timedOut = false;
    const timeout = window.setTimeout(() => { timedOut = true; controller.abort(); }, 25000);
    try {
      const recent = [
        ...[...quizzes].filter((q) => Number.isFinite(Date.parse(q.completedAt)))
          .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt)).slice(0, 5)
          .map((q) => q.quizTitle + ': ' + q.scorePercent + '%'),
        ...[...progress.activity].sort((a, b) => b.at - a.at).slice(0, 5).map((a) => a.title),
      ];
      const result = await generatePlan(candidates, context.dates, context.capacity, context.remaining, recent, controller.signal);
      slots = validateSlots(result, candidates, context.dates, context.capacity, context.remaining);
    } catch { if (controller.signal.aborted && !timedOut) return; }
    finally { window.clearTimeout(timeout); }
    if (controller.signal.aborted && !timedOut) return;
    const usedFallback = !slots?.length;
    const chosen = usedFallback ? fallbackSlots(candidates, context.dates, context.capacity, context.remaining) : slots!;
    update((p) => {
      const latest = planningContext(p, progress, today, daily);
      const available = candidates.filter((c) => !latest.retained.some((t) => t.source === c.id));
      const valid = validateSlots(chosen, available, latest.dates, latest.capacity, latest.remaining);
      return { ...p, tasks: applySlots(latest.retained, available,
        valid ?? fallbackSlots(available, latest.dates, latest.capacity, latest.remaining)) };
    });
    setBusy(false);
    setMessage(usedFallback ? 'AI was unavailable or returned an invalid plan. A local schedule was created.' : 'AI schedule created.');
  }
  const actualToday = actualMinutes(progress, [today]);
  const actualWeek = actualMinutes(progress, week);
  function taskRow(t: PlanTask) {
    return <article className="planner-task" key={t.id}>
      <div><strong>{t.title}</strong><p>{nameFor(t.course)} · {t.minutes} min · {t.priority} priority · {t.status}</p></div>
      <div className="flash-actions">
        {t.status === 'pending' && <>
          <Button size="sm" onClick={() => onStart(t)}>Study</Button>
          <Button size="sm" onClick={() => status(t.id, 'completed')}>Complete</Button>
          <Button size="sm" variant="ghost" onClick={() => status(t.id, 'skipped')}>Skip</Button>
        </>}
        {t.status !== 'pending' && <Button size="sm" onClick={() => status(t.id, 'pending')}>Reopen</Button>}
        <Button size="sm" variant="ghost" onClick={() => openTask(t)}>Edit / move</Button>
      </div>
    </article>;
  }
  return <section className="flash-page">
    <div className="flash-heading"><div><h2>Study Planner</h2><p>Plan around your courses and available time.</p></div>
      <div className="flash-actions"><Button onClick={openGoals}>Study goals</Button>
        <Button onClick={() => openTask('new')}>Add task</Button>
        <Button variant="primary" disabled={busy} onClick={() => { setWeekOffset(0); setView('daily'); void regenerate(); }}>
          {busy ? 'Planning…' : 'Generate this week'}</Button></div></div>
    {storageError && <p role="alert">Storage is unavailable. Changes may be lost on refresh.</p>}
    {message && <p role="status">{message}</p>}
    <div className="card flash-panel">
      <strong>Daily goal · {Math.round(actualToday)} / {daily} min</strong>
      <ProgressBar value={Math.min(100, actualToday / daily * 100)} />
      <strong>Weekly goal · {Math.round(actualWeek)} / {planner.weeklyMinutes} min</strong>
      <ProgressBar value={Math.min(100, actualWeek / planner.weeklyMinutes * 100)} />
    </div>
    <div className="flash-actions"><Button variant={view === 'daily' ? 'primary' : 'secondary'} onClick={() => setView('daily')}>Daily</Button>
      <Button variant={view === 'weekly' ? 'primary' : 'secondary'} onClick={() => setView('weekly')}>Weekly</Button></div>
    {view === 'weekly' && <div className="flash-actions">
      <Button size="sm" onClick={() => setWeekOffset((n) => n - 1)}>Previous week</Button>
      <strong>{shownWeek[0]} – {shownWeek[6]}</strong>
      <Button size="sm" onClick={() => setWeekOffset((n) => n + 1)}>Next week</Button>
      {weekOffset !== 0 && <Button size="sm" variant="ghost" onClick={() => setWeekOffset(0)}>This week</Button>}
      <span>{Math.round(actualMinutes(progress, shownWeek))} / {planner.weeklyMinutes} min recorded</span>
    </div>}
    {(view === 'daily' ? [today] : shownWeek).map((day) => {
      const tasks = planner.tasks.filter((t) => t.date === day || (day === today && t.date < today && t.status === 'pending'));
      const estimate = tasks.filter((t) => t.status !== 'skipped').reduce((n, t) => n + t.minutes, 0);
      return <div className="card flash-panel" key={day}>
        <h3>{day === today ? 'Today' : new Date(day + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long' })} · {day}</h3>
        <p>{estimate} min planned · {Math.round(actualMinutes(progress, [day]))} min recorded</p>
        {!tasks.length && <p className="flash-empty">No tasks scheduled.</p>}
        {tasks.map(taskRow)}
      </div>;
    })}
    <Modal open={goalsOpen} title="Study goals" onClose={() => setGoalsOpen(false)}>
      <form className="flash-form" onSubmit={(e) => { e.preventDefault(); setDaily(dailyDraft);
        update((p) => ({ ...p, weeklyMinutes: weeklyDraft, goals: goalsDraft })); setGoalsOpen(false); }}>
        <label>Daily minutes<input className="input" type="number" min={15} max={480} required value={dailyDraft} onChange={(e) => setDailyDraft(Number(e.target.value))} /></label>
        <label>Weekly minutes<input className="input" type="number" min={15} max={3360} required value={weeklyDraft} onChange={(e) => setWeeklyDraft(Number(e.target.value))} /></label>
        <p>Course or subject priorities and deadlines</p>
        <CoursePicker courses={courses} value={goalLink} onChange={setGoalLink} />
        <label>Priority<select className="input" value={goalPriority} onChange={(e) => setGoalPriority(e.target.value as Priority)}>
          <option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option></select></label>
        <label>Target completion date (optional)<input className="input" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></label>
        <Button disabled={!goalLink} onClick={addGoal}>Add or update goal</Button>
        {goalsDraft.map((g, i) => <div className="planner-task" key={g.courseId + (g.subjectId ?? '')}>
          <span>{nameFor(g)} · {g.priority} {g.deadline && '· ' + g.deadline}</span>
          <Button size="sm" variant="ghost" onClick={() => setGoalsDraft((prev) => prev.filter((_, n) => n !== i))}>Remove</Button>
        </div>)}
        <Button type="submit" variant="primary">Save goals</Button>
      </form>
    </Modal>
    <Modal open={!!editing} title={editing === 'new' ? 'Add study task' : 'Edit study task'} onClose={() => setEditing(null)}>
      <form className="flash-form" onSubmit={saveTask}>
        <label>Task title<input className="input" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label>Scheduled date<input className="input" type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label>Minutes<input className="input" type="number" min={1} max={480} required value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} /></label>
        <label>Priority<select className="input" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
          <option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option></select></label>
        <CoursePicker courses={courses} value={taskLink} onChange={setTaskLink} />
        <Button type="submit" variant="primary">Save task</Button>
        {editing && editing !== 'new' && <Button variant="danger" onClick={() => {
          const id = editing.id; update((p) => ({ ...p, tasks: p.tasks.filter((t) => t.id !== id) })); setEditing(null);
        }}>Delete task</Button>}
      </form>
    </Modal>
  </section>;
}
