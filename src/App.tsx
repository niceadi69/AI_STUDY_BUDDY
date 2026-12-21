import { useCallback, useState, type FormEvent } from 'react';
import { ChatPage } from './components/chat/ChatPage.tsx';
import { DashboardPage } from './components/dashboard/DashboardPage.tsx';
import { AppShell } from './components/layout/AppShell.tsx';
import { QuizPage } from './components/quiz/QuizPage.tsx';
import { SummarizerPage } from './components/summarizer/SummarizerPage.tsx';
import { Button } from './components/ui/Button.tsx';
import { Modal } from './components/ui/Modal.tsx';
import { ToastContainer } from './components/ui/Toast.tsx';
import { useStudyStore } from './hooks/useStudyStore.ts';
import { useTheme } from './hooks/useTheme.ts';
import type { NavRoute, ToastMessage, TutorMode } from './types/study.ts';

export function App() {
  const [activeRoute, setActiveRoute] = useState<NavRoute>('dashboard');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [pendingChatPrompt, setPendingChatPrompt] = useState<string | null>(null);
  const [prefilledQuizNotes, setPrefilledQuizNotes] = useState<{ title: string; text: string } | null>(null);

  const { theme, toggleTheme } = useTheme();
  const store = useStudyStore();

  // Settings form drafts
  const [draftName, setDraftName] = useState(store.profile.name);
  const [draftMajor, setDraftMajor] = useState(store.profile.major);
  const [draftGoal, setDraftGoal] = useState(String(store.profile.dailyGoalMinutes));
  const [draftTutorMode, setDraftTutorMode] = useState<TutorMode>(store.profile.preferredTutorMode);

  const pushToast = useCallback(
    (text: string, variant: ToastMessage['variant'] = 'info') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, text, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const openSettings = () => {
    setDraftName(store.profile.name);
    setDraftMajor(store.profile.major);
    setDraftGoal(String(store.profile.dailyGoalMinutes));
    setDraftTutorMode(store.profile.preferredTutorMode);
    setSettingsOpen(true);
  };

  const handleSaveSettings = (e: FormEvent) => {
    e.preventDefault();
    const goalNum = Math.max(15, Math.min(480, Number(draftGoal) || 120));
    store.setProfile({
      ...store.profile,
      name: draftName.trim() || 'Student',
      major: draftMajor.trim() || 'General Studies',
      dailyGoalMinutes: goalNum,
      preferredTutorMode: draftTutorMode,
    });
    setSettingsOpen(false);
    pushToast('Study preferences saved', 'success');
  };

  const handleStartTopicChat = useCallback((prompt: string) => {
    setPendingChatPrompt(prompt);
    setActiveRoute('chat');
  }, []);

  const handleQuizFromNote = useCallback((title: string, text: string) => {
    setPrefilledQuizNotes({ title, text });
    setActiveRoute('quiz');
  }, []);

  const consumePendingPrompt = useCallback(() => setPendingChatPrompt(null), []);
  const consumePrefilledNotes = useCallback(() => setPrefilledQuizNotes(null), []);

  return (
    <>
      <AppShell
        activeRoute={activeRoute}
        onNavigate={setActiveRoute}
        theme={theme}
        onToggleTheme={toggleTheme}
        profile={store.profile}
        stats={store.stats}
        savedSummariesCount={store.savedSummaries.length}
        quizAttemptsCount={store.quizAttempts.length}
        chatThreadsCount={store.chatThreads.length}
        onOpenSettings={openSettings}
        flushContent={activeRoute === 'chat'}
      >
        {activeRoute === 'dashboard' && (
          <DashboardPage
            profile={store.profile}
            stats={store.stats}
            courses={store.courses}
            tasks={store.tasks}
            activity={store.activity}
            onNavigate={setActiveRoute}
            onToggleTask={store.toggleTask}
            onAddTask={(title, subject) => {
              store.addTask(title, subject);
              pushToast('Task added to checklist', 'success');
            }}
            onDeleteTask={store.deleteTask}
            onStartTopicChat={handleStartTopicChat}
          />
        )}

        {activeRoute === 'chat' && (
          <ChatPage
            threads={store.chatThreads}
            onThreadsChange={store.setChatThreads}
            userName={store.profile.name}
            defaultMode={store.profile.preferredTutorMode}
            pendingPrompt={pendingChatPrompt}
            onConsumePendingPrompt={consumePendingPrompt}
            onChatActivity={store.recordChatActivity}
            onToast={pushToast}
            onSendToSummarizer={() => setActiveRoute('summarizer')}
          />
        )}

        {activeRoute === 'summarizer' && (
          <SummarizerPage
            savedSummaries={store.savedSummaries}
            onRecordSummary={store.recordSummary}
            onDeleteSummary={store.deleteSummary}
            onGenerateQuizFromNote={handleQuizFromNote}
            onAskTutorAboutNote={(noteTitle) =>
              handleStartTopicChat(`Break down the key concepts from "${noteTitle}" with an analogy`)
            }
            onToast={pushToast}
          />
        )}

        {activeRoute === 'quiz' && (
          <QuizPage
            attempts={store.quizAttempts}
            prefilledNotes={prefilledQuizNotes}
            onConsumePrefilledNotes={consumePrefilledNotes}
            onRecordAttempt={store.recordQuizAttempt}
            onAskTutor={handleStartTopicChat}
            onToast={pushToast}
          />
        )}
      </AppShell>

      <Modal
        open={settingsOpen}
        title="Study Preferences"
        subtitle="Customize your profile, daily focus target, and default AI tutor style"
        onClose={() => setSettingsOpen(false)}
      >
        <form onSubmit={handleSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label className="field-label" htmlFor="pref-name">
              Display Name
            </label>
            <input
              id="pref-name"
              className="input"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
            />
          </div>

          <div>
            <label className="field-label" htmlFor="pref-major">
              Major / Focus Area
            </label>
            <input
              id="pref-major"
              className="input"
              value={draftMajor}
              onChange={(e) => setDraftMajor(e.target.value)}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label className="field-label" htmlFor="pref-goal">
                Daily Goal (minutes)
              </label>
              <input
                id="pref-goal"
                className="input tabular-nums"
                type="number"
                min={15}
                max={480}
                step={15}
                value={draftGoal}
                onChange={(e) => setDraftGoal(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label" htmlFor="pref-mode">
                Default Tutor Mode
              </label>
              <select
                id="pref-mode"
                className="select"
                value={draftTutorMode}
                onChange={(e) => setDraftTutorMode(e.target.value as TutorMode)}
              >
                <option value="tutor">Tutor</option>
                <option value="socratic">Socratic</option>
                <option value="exam">Exam Prep</option>
                <option value="quick">Quick</option>
              </select>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              paddingTop: 14,
              borderTop: '1px solid var(--border-subtle)',
              flexWrap: 'wrap',
            }}
          >
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => {
                store.resetDemoData();
                setSettingsOpen(false);
                pushToast('Demo data restored to defaults', 'info');
              }}
            >
              Reset Demo Data
            </Button>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button type="button" variant="secondary" onClick={() => setSettingsOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save Changes
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default App;
