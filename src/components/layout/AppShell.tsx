import { useState, type ReactNode } from 'react';
import type { NavRoute, StudyStats, ThemeMode, UserProfile } from '../../types/study.ts';
import { Sidebar } from './Sidebar.tsx';
import { TopBar } from './TopBar.tsx';

interface AppShellProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  profile: UserProfile;
  userEmail?: string;
  stats: StudyStats;
  savedSummariesCount: number;
  quizAttemptsCount: number;
  chatThreadsCount: number;
  onOpenSettings: () => void;
  flushContent?: boolean;
  children: ReactNode;
}

export function AppShell({
  activeRoute,
  onNavigate,
  theme,
  onToggleTheme,
  profile,
  userEmail,
  stats,
  savedSummariesCount,
  quizAttemptsCount,
  chatThreadsCount,
  onOpenSettings,
  flushContent = false,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="app-shell">
      <Sidebar
        activeRoute={activeRoute}
        onNavigate={onNavigate}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        profile={profile}
        userEmail={userEmail}
        stats={stats}
        savedSummariesCount={savedSummariesCount}
        quizAttemptsCount={quizAttemptsCount}
        chatThreadsCount={chatThreadsCount}
        onOpenSettings={onOpenSettings}
      />
      <div className="app-main">
        <TopBar
          activeRoute={activeRoute}
          theme={theme}
          onToggleTheme={onToggleTheme}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onQuickNavigate={onNavigate}
        />
        <main className={flushContent ? 'app-content app-content-flush' : 'app-content'}>
          {children}
        </main>
      </div>
    </div>
  );
}
