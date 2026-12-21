import type { NavRoute, StudyStats, UserProfile } from '../../types/study.ts';
import { formatStudyTime } from '../../services/studyProgress.ts';
import {
  BrainIcon,
  CloseIcon,
  DashboardIcon,
  FileTextIcon,
  FlameIcon,
  MessageIcon,
  LayersIcon,
  SettingsIcon,
  SparklesIcon,
} from '../ui/Icons.tsx';
import { ProgressBar } from '../ui/ProgressBar.tsx';

interface SidebarProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  profile: UserProfile;
  userEmail?: string;
  stats: StudyStats;
  savedSummariesCount: number;
  quizAttemptsCount: number;
  chatThreadsCount: number;
  onOpenSettings: () => void;
}

const NAV_ITEMS: { id: NavRoute; label: string; description: string; icon: typeof DashboardIcon }[] = [
  { id: 'dashboard', label: 'Dashboard', description: 'Overview & analytics', icon: DashboardIcon },
  { id: 'chat', label: 'AI Tutor', description: 'Interactive chat', icon: MessageIcon },
  { id: 'summarizer', label: 'Notes Summarizer', description: 'Extract & flashcards', icon: FileTextIcon },
  { id: 'quiz', label: 'Quiz Generator', description: 'Practice & review', icon: BrainIcon },
  { id: 'flashcards', label: 'Flashcards', description: 'Spaced repetition', icon: LayersIcon },
  { id: 'planner', label: 'Study Planner', description: 'Goals & schedules', icon: FlameIcon },
  { id: 'documents', label: 'Documents', description: 'Study materials', icon: FileTextIcon },
];

export function Sidebar({
  activeRoute,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  profile,
  userEmail,
  stats,
  savedSummariesCount,
  quizAttemptsCount,
  chatThreadsCount,
  onOpenSettings,
}: SidebarProps) {
  const dailyPct = Math.min(100, Math.round((stats.todayMinutes / Math.max(1, profile.dailyGoalMinutes)) * 100));
  const initials = profile.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

  const getBadge = (route: NavRoute): string | null => {
    if (route === 'chat' && chatThreadsCount > 0) return String(chatThreadsCount);
    if (route === 'summarizer' && savedSummariesCount > 0) return String(savedSummariesCount);
    if (route === 'quiz' && quizAttemptsCount > 0) return String(quizAttemptsCount);
    return null;
  };

  return (
    <>
      {mobileOpen && <div className="sidebar-backdrop" onClick={onCloseMobile} />}
      <aside className={`app-sidebar ${mobileOpen ? 'open' : ''}`} aria-label="Primary navigation">
        <div className="sidebar-inner">
          {/* Brand */}
          <div className="brand-row">
            <button
              type="button"
              className="brand-link"
              onClick={() => {
                onNavigate('dashboard');
                onCloseMobile();
              }}
            >
              <div className="brand-mark">
                <SparklesIcon size={20} />
              </div>
              <div>
                <div
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontWeight: 800,
                    fontSize: 17,
                    letterSpacing: '-0.03em',
                    color: 'var(--text-primary)',
                    lineHeight: 1.15,
                  }}
                >
                  Lumina
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 500 }}>
                  AI Study Buddy
                </div>
              </div>
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm mobile-menu-btn"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
            >
              <CloseIcon size={17} />
            </button>
          </div>

          {/* Navigation */}
          <nav style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
            <div
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.07em',
                color: 'var(--text-subtle)',
                padding: '6px 12px 4px',
              }}
            >
              Workspace
            </div>
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeRoute === item.id;
              const badge = getBadge(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${isActive ? 'active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => {
                    onNavigate(item.id);
                    onCloseMobile();
                  }}
                >
                  <Icon size={18} />
                  <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.2 }}>
                    <span>{item.label}</span>
                  </span>
                  {badge && <span className="nav-item-badge tabular-nums">{badge}</span>}
                </button>
              );
            })}

            <div style={{ marginTop: 18 }}>
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.07em',
                  color: 'var(--text-subtle)',
                  padding: '0 12px 6px',
                }}
              >
                Mode
              </div>
              <div
                style={{
                  margin: '0 4px',
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-surface-muted)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: 12,
                  color: 'var(--text-muted)',
                  lineHeight: 1.45,
                }}
              >
                <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>
                  Groq Backend
                </div>
                AI Tutor calls your Express API with server-side <code>GROQ_API_KEY</code>.
              </div>
            </div>
          </nav>

          {/* Daily goal card */}
          <div
            style={{
              padding: 14,
              borderRadius: 'var(--radius-md)',
              background: 'var(--accent-gradient-soft)',
              border: '1px solid var(--accent-border)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 8,
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: 'var(--accent-text)',
                }}
              >
                <FlameIcon size={15} />
                {stats.streakDays}-day streak
              </span>
              <span className="tabular-nums" style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-text)' }}>
                {dailyPct}%
              </span>
            </div>
            <ProgressBar value={dailyPct} color="var(--accent-primary)" height={6} />
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 7 }}>
              <strong className="tabular-nums">{formatStudyTime(stats.todayMinutes)}</strong> of {profile.dailyGoalMinutes} min goal today
            </div>
          </div>

          {/* Profile button */}
          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              onCloseMobile();
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '10px 10px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-surface)',
              textAlign: 'left',
              transition: 'border-color var(--transition-fast), background-color var(--transition-fast)',
            }}
          >
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                background: 'var(--accent-gradient)',
                color: '#fff',
                fontWeight: 700,
                fontSize: 12.5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {initials || 'ST'}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 600,
                  fontSize: 13,
                  color: 'var(--text-primary)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {profile.name}
              </div>
              <div
                style={{
                  fontSize: 11.5,
                  color: 'var(--text-muted)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {userEmail || profile.semester}
              </div>
            </div>
            <span style={{ color: 'var(--text-subtle)', display: 'flex' }}>
              <SettingsIcon size={16} />
            </span>
          </button>
        </div>
      </aside>
    </>
  );
}
