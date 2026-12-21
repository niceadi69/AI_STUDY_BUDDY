import { useAuth } from '../../contexts/AuthProvider';
import type { NavRoute, ThemeMode } from '../../types/study.ts';
import { Badge } from '../ui/Badge.tsx';
import { Button } from '../ui/Button.tsx';
import { MenuIcon, MoonIcon, SparklesIcon, SunIcon } from '../ui/Icons.tsx';

interface TopBarProps {
  activeRoute: NavRoute;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenMobileMenu: () => void;
  onQuickNavigate: (route: NavRoute) => void;
}

const ROUTE_META: Record<NavRoute, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Track progress, courses, and daily study momentum',
  },
  chat: {
    title: 'AI Tutor',
    subtitle: 'Ask questions, test intuition, and explore concepts step by step',
  },
  summarizer: {
    title: 'Notes Summarizer',
    subtitle: 'Turn raw lecture notes into crisp takeaways and flashcards',
  },
  quiz: {
    title: 'Quiz Generator',
    subtitle: 'Build quizzes from your notes or course handouts',
  },
  flashcards: { title: 'Flashcards', subtitle: 'Create decks and review cards with spaced repetition' },
  planner: { title: 'Study Planner', subtitle: 'Plan your day and week around your study goals' },
  documents: { title: 'Documents', subtitle: 'Manage study materials and use them with AI tools' },
};

export function TopBar({
  activeRoute,
  theme,
  onToggleTheme,
  onOpenMobileMenu,
  onQuickNavigate,
}: TopBarProps) {
  const meta = ROUTE_META[activeRoute];
  const { signOut } = useAuth();

  return (
    <header className="app-topbar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
        <Button
          variant="secondary"
          size="sm"
          iconOnly
          className="mobile-menu-btn"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
        >
          <MenuIcon size={18} />
        </Button>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h1 style={{ fontSize: 18.5, fontWeight: 700, whiteSpace: 'nowrap' }}>{meta.title}</h1>
            <Badge variant="accent">Groq AI</Badge>
          </div>
          <p
            style={{
              fontSize: 12,
              color: 'var(--text-muted)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {meta.subtitle}
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        {activeRoute !== 'chat' && (
          <Button
            variant="soft"
            size="sm"
            onClick={() => onQuickNavigate('chat')}
            className="hide-xs"
          >
            <SparklesIcon size={15} />
            Ask Tutor
          </Button>
        )}
        <Button
          variant="secondary"
          size="sm"
          iconOnly
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
        >
          {theme === 'light' ? <MoonIcon size={17} /> : <SunIcon size={17} />}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            void signOut().catch((error) => {
              console.error('Sign out failed:', error);
              alert('Unable to sign out. Please try again.');
            });
          }}
        >
          Sign Out
        </Button>
      </div>
    </header>
  );
}
