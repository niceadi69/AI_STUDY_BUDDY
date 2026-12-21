import type { Course } from '../../services/courses.ts';
import type { FlashLibrary } from '../../services/flashcards.ts';
import type { QuizAttempt } from '../../types/study.ts';
import { actualMinutes, recommendations, weekDates, type Planner } from '../../services/planner.ts';
import type { StudyProgress } from '../../services/studyProgress.ts';
import { useLocalToday } from '../../hooks/useLocalToday.ts';
import { Button } from '../ui/Button.tsx';
import { Card, CardHeader } from '../ui/Card.tsx';
import { ProgressBar } from '../ui/ProgressBar.tsx';

export function PlannerOverview({ planner, courses, progress, daily, flashcards, quizzes, onOpen }: {
  planner: Planner; courses: Course[]; progress: StudyProgress; daily: number; flashcards: FlashLibrary;
  quizzes: QuizAttempt[]; onOpen: () => void;
}) {
  const today = useLocalToday();
  const dayMinutes = actualMinutes(progress, [today]);
  const weekMinutes = actualMinutes(progress, weekDates(today));
  const tasks = planner.tasks.filter((t) => t.date <= today && t.status === 'pending')
    .sort((a, b) => Number(b.priority === 'high') - Number(a.priority === 'high') || a.date.localeCompare(b.date));
  const suggestion = tasks.length ? null : recommendations(courses, flashcards, quizzes, progress, planner, today)[0];
  const resolved = planner.tasks.filter((t) => t.date === today && t.status !== 'pending');
  const deadlines = planner.goals.filter((g) => g.deadline && g.deadline >= today)
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!)).slice(0, 4);
  return <Card style={{ padding: 22 }}>
    <CardHeader title="Today's study plan" subtitle="Goals, upcoming deadlines and your next task"
      action={<Button variant="soft" onClick={onOpen}>Open planner</Button>} />
    <div className="flash-grid">
      <div className="flash-panel"><strong>Daily · {Math.round(dayMinutes)} / {daily} min</strong>
        <ProgressBar value={Math.min(100, dayMinutes / Math.max(1, daily) * 100)} /></div>
      <div className="flash-panel"><strong>Weekly · {Math.round(weekMinutes)} / {planner.weeklyMinutes} min</strong>
        <ProgressBar value={Math.min(100, weekMinutes / planner.weeklyMinutes * 100)} /></div>
    </div>
    <div className="flash-panel"><strong>Next recommended task</strong>
      <p>{tasks[0] ? tasks[0].title + ' · ' + tasks[0].minutes + ' min' : suggestion
        ? suggestion.title + ' · ' + suggestion.minutes + ' min (suggested)' : 'No study tasks available yet.'}</p>
      {tasks.slice(1, 5).map((t) => <p key={t.id}>{t.title} · {t.minutes} min</p>)}
      {resolved.map((t) => <p key={t.id}>{t.title} · {t.status}</p>)}
    </div>
    <div className="flash-panel"><strong>Upcoming deadlines</strong>
      {!deadlines.length && <p>No upcoming deadlines set.</p>}
      {deadlines.map((g) => {
        const c = courses.find((x) => x.id === g.courseId);
        const s = c?.subjects.find((x) => x.id === g.subjectId);
        return <p key={g.courseId + (g.subjectId ?? '')}>{c?.name ?? 'Course'}{s && ' · ' + s.name} · {g.deadline}</p>;
      })}
    </div>
  </Card>;
}
