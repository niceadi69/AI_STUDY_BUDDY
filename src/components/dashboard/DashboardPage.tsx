import type {
  ActivityItem,
  CourseItem,
  NavRoute,
  StudyStats,
  StudyTask,
  UserProfile,
} from '../../types/study.ts';
import { Badge } from '../ui/Badge.tsx';
import { Button } from '../ui/Button.tsx';
import { Card, CardHeader } from '../ui/Card.tsx';
import {
  ArrowRightIcon,
  BrainIcon,
  CheckCircleIcon,
  ClockIcon,
  FileTextIcon,
  FlameIcon,
  MessageIcon,
  SparklesIcon,
  TrophyIcon,
} from '../ui/Icons.tsx';
import { ProgressBar, ProgressRing } from '../ui/ProgressBar.tsx';
import { StudyChart } from './StudyChart.tsx';
import { UpcomingTasks } from './UpcomingTasks.tsx';

interface DashboardPageProps {
  profile: UserProfile;
  stats: StudyStats;
  courses: CourseItem[];
  tasks: StudyTask[];
  activity: ActivityItem[];
  onNavigate: (route: NavRoute) => void;
  onToggleTask: (id: string) => void;
  onAddTask: (title: string, subject: string) => void;
  onDeleteTask: (id: string) => void;
  onStartTopicChat: (topic: string) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function getActivityVisual(type: ActivityItem['type']) {
  switch (type) {
    case 'quiz':
      return { icon: BrainIcon, bg: 'var(--accent-soft)', color: 'var(--accent-primary)' };
    case 'summary':
      return { icon: FileTextIcon, bg: 'var(--success-soft)', color: 'var(--success)' };
    case 'chat':
      return { icon: MessageIcon, bg: 'var(--info-soft)', color: 'var(--info)' };
    default:
      return { icon: CheckCircleIcon, bg: 'var(--warning-soft)', color: 'var(--warning)' };
  }
}

export function DashboardPage({
  profile,
  stats,
  courses,
  tasks,
  activity,
  onNavigate,
  onToggleTask,
  onAddTask,
  onDeleteTask,
  onStartTopicChat,
}: DashboardPageProps) {
  const firstName = profile.name.split(' ')[0] || 'Student';
  const weeklyHoursTotal = stats.weeklyHours.reduce((sum, h) => sum + h, 0);
  const dailyGoalPct = Math.min(
    100,
    Math.round((stats.todayMinutes / Math.max(1, profile.dailyGoalMinutes)) * 100),
  );
  const minutesLeft = Math.max(0, profile.dailyGoalMinutes - stats.todayMinutes);

  const kpis = [
    {
      label: 'Study Streak',
      value: `${stats.streakDays} days`,
      delta: '+3 vs last month',
      icon: FlameIcon,
      bg: 'var(--warning-soft)',
      color: 'var(--warning)',
    },
    {
      label: 'Weekly Focus',
      value: `${weeklyHoursTotal.toFixed(1)} hrs`,
      delta: `${stats.todayMinutes} min logged today`,
      icon: ClockIcon,
      bg: 'var(--info-soft)',
      color: 'var(--info)',
    },
    {
      label: 'Notes Summarized',
      value: String(stats.notesSummarized),
      delta: `${stats.flashcardsReviewed} flashcards made`,
      icon: FileTextIcon,
      bg: 'var(--success-soft)',
      color: 'var(--success)',
    },
    {
      label: 'Quiz Mastery',
      value: `${stats.averageQuizScore}%`,
      delta: `${stats.quizzesCompleted} quizzes completed`,
      icon: TrophyIcon,
      bg: 'var(--accent-soft)',
      color: 'var(--accent-primary)',
    },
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
              ? `You are ${minutesLeft} focused minutes away from hitting your daily study goal. Keep the ${stats.streakDays}-day streak alive!`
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
              {stats.todayMinutes} / {profile.dailyGoalMinutes}m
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
        <StudyChart labels={stats.weeklyLabels} values={stats.weeklyHours} goalHours={2.5} />
        <UpcomingTasks
          tasks={tasks}
          onToggleTask={onToggleTask}
          onAddTask={onAddTask}
          onDeleteTask={onDeleteTask}
        />
      </section>

      {/* Courses + Recent activity */}
      <section className="grid-dashboard-bottom">
        <Card style={{ padding: 22 }} className="animate-slide-up stagger-4">
          <CardHeader
            title="Active Courses"
            subtitle="Jump straight into a topic with your AI tutor"
            action={
              <Badge variant="neutral">{courses.length} enrolled</Badge>
            }
          />
          <div className="grid-courses">
            {courses.map((course) => (
              <div
                key={course.id}
                style={{
                  padding: 15,
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-surface-muted)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: course.color,
                      letterSpacing: '0.03em',
                    }}
                  >
                    {course.code}
                  </span>
                  <span className="tabular-nums" style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)' }}>
                    {course.progress}%
                  </span>
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--text-primary)', lineHeight: 1.3 }}>
                    {course.name}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
                    Next: {course.nextTopic}
                  </div>
                </div>
                <ProgressBar value={course.progress} color={course.color} height={6} />
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 }}>
                  <span style={{ fontSize: 11, color: 'var(--text-subtle)' }}>
                    {course.modulesDone}/{course.modulesTotal} modules
                  </span>
                  <button
                    type="button"
                    onClick={() => onStartTopicChat(`Explain ${course.nextTopic} from ${course.name}`)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--accent-text)',
                      fontSize: 12,
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: 0,
                    }}
                  >
                    Study <ArrowRightIcon size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card style={{ padding: 22 }} className="animate-slide-up stagger-5">
          <CardHeader
            title="Recent Activity"
            subtitle="Live updates from your study sessions"
            action={
              <Button variant="ghost" size="sm" onClick={() => onNavigate('quiz')}>
                Practice <ArrowRightIcon size={14} />
              </Button>
            }
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {activity.slice(0, 5).map((item) => {
              const visual = getActivityVisual(item.type);
              const Icon = visual.icon;
              return (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 12,
                    paddingBottom: 12,
                    borderBottom: '1px solid var(--border-subtle)',
                  }}
                >
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      background: visual.bg,
                      color: visual.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Icon size={16} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                      {item.title}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                      {item.detail}
                    </div>
                  </div>
                  <span style={{ fontSize: 11.5, color: 'var(--text-subtle)', whiteSpace: 'nowrap' }}>
                    {item.timestamp}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      </section>
    </div>
  );
}
