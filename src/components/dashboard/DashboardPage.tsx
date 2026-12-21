import type {
  NavRoute,
  StudyStats,
  StudyTask,
  QuizAttempt,
  UserProfile,
} from '../../types/study.ts';
import { formatStudyTime, type StudySession } from '../../services/studyProgress.ts';
import { Badge } from '../ui/Badge.tsx';
import { Button } from '../ui/Button.tsx';
import { Card, CardHeader } from '../ui/Card.tsx';
import {
  ArrowRightIcon,
  BrainIcon,
  ClockIcon,
  FileTextIcon,
  FlameIcon,
  MessageIcon,
  SparklesIcon,
  TrophyIcon,
} from '../ui/Icons.tsx';
import { ProgressRing } from '../ui/ProgressBar.tsx';
import { CourseManager } from '../courses/CourseManager.tsx';
import type { Course, CourseChange, CourseLink } from '../../services/courses.ts';
import type { StudyProgress } from '../../services/studyProgress.ts';
import { flashStats, type FlashLibrary } from '../../services/flashcards.ts';
import type { Planner } from '../../services/planner.ts';
import { PlannerOverview } from '../planner/PlannerOverview.tsx';
import { StudyChart } from './StudyChart.tsx';
import { UpcomingTasks } from './UpcomingTasks.tsx';

interface DashboardPageProps {
  profile: UserProfile;
  stats: StudyStats;
  courses: Course[];
  progress: StudyProgress;
  flashcards: FlashLibrary;
  planner: Planner;
  quizzes: QuizAttempt[];
  onCourseChange: (change: CourseChange) => void;
  onStudyCourse: (link: CourseLink) => void;
  tasks: StudyTask[];
  totalMinutes: number;
  sessions: StudySession[];
  onNavigate: (route: NavRoute) => void;
  onToggleTask: (id: string) => void;
  onAddTask: (title: string, subject: string) => void;
  onDeleteTask: (id: string) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardPage({
  profile,
  stats,
  courses,
  tasks,
  totalMinutes,
  sessions,
  onNavigate,
  onToggleTask,
  onAddTask,
  onDeleteTask,
  progress,
  flashcards,
  planner,
  quizzes,
  onCourseChange,
  onStudyCourse,
}: DashboardPageProps) {
  const firstName = profile.name.split(' ')[0] || 'Student';
  const flash = flashStats(flashcards);
  const dailyGoalPct = Math.min(
    100,
    Math.round((stats.todayMinutes / Math.max(1, profile.dailyGoalMinutes)) * 100),
  );
  const minutesLeft = Math.max(0, Math.ceil(profile.dailyGoalMinutes - stats.todayMinutes));

  const kpis = [
    { label: 'Study Streak', value: stats.streakDays + ' days', delta: 'Consecutive study days',
      icon: FlameIcon, bg: 'var(--warning-soft)', color: 'var(--warning)' },
    { label: 'Total Study Time', value: formatStudyTime(totalMinutes), delta: formatStudyTime(stats.todayMinutes) + ' today',
      icon: ClockIcon, bg: 'var(--info-soft)', color: 'var(--info)' },
    { label: 'Quizzes Completed', value: String(stats.quizzesCompleted), delta: 'Recorded quiz attempts',
      icon: BrainIcon, bg: 'var(--success-soft)', color: 'var(--success)' },
    { label: 'Average Quiz Score', value: stats.quizzesCompleted ? stats.averageQuizScore + '%' : '—',
      delta: stats.quizzesCompleted ? 'Across completed quizzes' : 'No quizzes completed yet',
      icon: TrophyIcon, bg: 'var(--accent-soft)', color: 'var(--accent-primary)' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Welcome hero */}
      <section className="hero-banner animate-slide-up">
        <div style={{ position: 'relative', zIndex: 2, maxWidth: 620 }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '5px 11px',
              borderRadius: 999,
              background: 'rgba(255, 255, 255, 0.16)',
              border: '1px solid rgba(255, 255, 255, 0.25)',
              fontSize: 12,
              fontWeight: 600,
              marginBottom: 14,
            }}
          >
            <SparklesIcon size={14} />
            {profile.major}
          </div>
          <h2 style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em' }}>
            {getGreeting()}, {firstName}!
          </h2>
          <p style={{ fontSize: 14.5, opacity: 0.9, marginTop: 8, lineHeight: 1.55 }}>
            {minutesLeft > 0
              ? `You are ${minutesLeft} focused minutes away from hitting your daily study goal. Your current streak is ${stats.streakDays} days.`
              : `Daily goal smashed! You logged ${stats.todayMinutes} focused minutes today — ready for a quick review quiz?`}
          </p>
          <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
            <Button className="hero-btn-light" onClick={() => onNavigate('chat')}>
              <MessageIcon size={16} />
              Start AI Tutor Session
            </Button>
            <Button className="hero-btn-glass" onClick={() => onNavigate('summarizer')}>
              <FileTextIcon size={16} />
              Summarize Notes
            </Button>
            <Button className="hero-btn-glass" onClick={() => onNavigate('quiz')}>
              <BrainIcon size={16} />
              Take a Quiz
            </Button>
          </div>
        </div>

        <div
          style={{
            position: 'relative',
            zIndex: 2,
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            padding: '16px 20px',
            borderRadius: 'var(--radius-lg)',
            background: 'rgba(255, 255, 255, 0.14)',
            border: '1px solid rgba(255, 255, 255, 0.24)',
            backdropFilter: 'blur(10px)',
          }}
        >
          <ProgressRing
            value={dailyGoalPct}
            size={92}
            strokeWidth={9}
            color="#ffffff"
            trackColor="rgba(255, 255, 255, 0.25)"
            label={`${dailyGoalPct}%`}
            sublabel="Today"
            textColor="#ffffff"
          />
          <div>
            <div style={{ fontSize: 12, opacity: 0.85, fontWeight: 600 }}>Daily Target</div>
            <div
              className="tabular-nums"
              style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 800, marginTop: 2 }}
            >
              {formatStudyTime(stats.todayMinutes)} / {profile.dailyGoalMinutes}m
            </div>
            <div style={{ fontSize: 12, opacity: 0.82, marginTop: 4 }}>
              {minutesLeft > 0 ? `${minutesLeft} min left` : 'Goal completed'}
            </div>
          </div>
        </div>
      </section>

      {/* KPI cards */}
      <section className="grid-kpi">
        {kpis.map((kpi, idx) => {
          const Icon = kpi.icon;
          return (
            <Card
              key={kpi.label}
              interactive
              style={{ padding: 20 }}
              className={`animate-slide-up stagger-${idx + 1}`}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)' }}>
                  {kpi.label}
                </span>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 11,
                    background: kpi.bg,
                    color: kpi.color,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon size={18} />
                </div>
              </div>
              <div
                className="tabular-nums"
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 26,
                  fontWeight: 800,
                  letterSpacing: '-0.03em',
                  color: 'var(--text-primary)',
                }}
              >
                {kpi.value}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>{kpi.delta}</div>
            </Card>
          );
        })}
      </section>

      {/* Chart + Tasks */}
      <section className="grid-dashboard-main">
        <StudyChart labels={stats.weeklyLabels} values={stats.weeklyHours.map((h) => h * 60)} goalMinutes={profile.dailyGoalMinutes} />
        <UpcomingTasks
          tasks={tasks}
          onToggleTask={onToggleTask}
          onAddTask={onAddTask}
          onDeleteTask={onDeleteTask}
        />
      </section>

      <PlannerOverview planner={planner} courses={courses} progress={progress} daily={profile.dailyGoalMinutes}
        flashcards={flashcards} quizzes={quizzes}
        onOpen={() => onNavigate('planner')} />
      <Card style={{ padding: 22 }}>
        <CardHeader title="Flashcard activity" subtitle="Your spaced repetition progress"
          action={<Button variant="soft" onClick={() => onNavigate('flashcards')}>Open flashcards</Button>} />
        <div className="flash-grid">
          {[['Total cards', flash.total], ['Due today', flash.due], ['Mastered', flash.mastered],
            ['Review sessions', flash.sessions.length]].map(([label, value]) =>
            <div className="flash-panel" key={label}><strong>{value}</strong><p>{label}</p></div>)}
        </div>
        <h3 style={{ marginTop: 16 }}>Recent flashcard activity</h3>
        {!flash.sessions.length && <p className="course-empty">Complete a review session to see it here.</p>}
        {[...flash.sessions].sort((a, b) => b.endedAt - a.endedAt).slice(0, 5).map((s) =>
          <p key={s.id}>{s.groups.reduce((n, g) => n + g.count, 0)} reviewed · {new Date(s.endedAt).toLocaleString()}</p>)}
      </Card>
      <CourseManager courses={courses} progress={progress} flashcards={flashcards} onChange={onCourseChange} onStudy={onStudyCourse} />

      {/* Recent study sessions */}
      <section className="grid-dashboard-bottom">
        <Card style={{ padding: 22 }} className="animate-slide-up stagger-5">
          <CardHeader
            title="Recent Study Sessions"
            subtitle="Time recorded across study tools"
            action={<Button variant="ghost" size="sm" onClick={() => onNavigate('quiz')}>Practice <ArrowRightIcon size={14} /></Button>}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {sessions.length === 0 && <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>No study sessions recorded yet.</p>}
            {[...sessions].sort((a, b) => b.endedAt - a.endedAt).slice(0, 5).map((session) => {
              const Icon = session.mode === 'chat' ? MessageIcon : session.mode === 'quiz' ? BrainIcon : FileTextIcon;
              const minutes = session.days.reduce((sum, day) => sum + day.milliseconds, 0) / 60000;
              const label = session.mode === 'chat' ? 'AI Tutor' : session.mode === 'quiz' ? 'Quiz' : session.mode === 'flashcards' ? 'Flashcards' : 'Notes Summarizer';
              return (
                <div key={session.id} style={{ display: 'flex', alignItems: 'center', gap: 12, paddingBottom: 12, borderBottom: '1px solid var(--border-subtle)' }}>
                  <span style={{ color: 'var(--accent-primary)', display: 'flex' }}><Icon size={20} /></span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{label}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{new Date(session.endedAt).toLocaleString()}</div>
                  </div>
                  <Badge variant="neutral">{formatStudyTime(minutes)}</Badge>
                </div>
              );
            })}
          </div>
        </Card>
      </section>
    </div>
  );
}
