import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { useAuth } from './contexts/AuthProvider.tsx';
import { useLocalStorage } from './hooks/useLocalStorage.ts';
import { displayUserName } from './services/userIdentity.ts';
import { ChatPage } from './components/chat/ChatPage.tsx';
import { CoursePicker } from './components/courses/CoursePicker.tsx';
import { DashboardPage } from './components/dashboard/DashboardPage.tsx';
import { DocumentsPage, type DocumentAction } from './components/documents/DocumentsPage.tsx';
import { FlashcardsPage } from './components/flashcards/FlashcardsPage.tsx';
import { PlannerPage } from './components/planner/PlannerPage.tsx';
import { AppShell } from './components/layout/AppShell.tsx';
import { QuizPage } from './components/quiz/QuizPage.tsx';
import { SummarizerPage } from './components/summarizer/SummarizerPage.tsx';
import { Button } from './components/ui/Button.tsx';
import { Modal } from './components/ui/Modal.tsx';
import { ToastContainer } from './components/ui/Toast.tsx';
import { useStudyStore } from './hooks/useStudyStore.ts';
import { useCourses } from './hooks/useCourses.ts';
import { useFlashcards } from './hooks/useFlashcards.ts';
import { usePlanner } from './hooks/usePlanner.ts';
import type { PlanTask } from './services/planner.ts';
import { newCard } from './services/flashcards.ts';
import type { StudyDocument } from './services/documentsApi.ts';
import type { GeneratedCard } from './services/flashcardApi.ts';
import { validLink, type CourseLink } from './services/courses.ts';
import { useStudyProgress } from './hooks/useStudyProgress.ts';
import { useTheme } from './hooks/useTheme.ts';
import type { NavRoute, QuizAttempt, SummaryResult, ToastMessage, TutorMode } from './types/study.ts';

export function App() {
  const { user } = useAuth();
  const [displayNames, setDisplayNames] = useLocalStorage<Record<string, string>>('lumina_display_names', {});
  const [activeRoute, setActiveRoute] = useState<NavRoute>('dashboard');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [pendingChatPrompt, setPendingChatPrompt] = useState<string | null>(null);
  const [prefilledQuizNotes, setPrefilledQuizNotes] = useState<{ title: string; text: string } | null>(null);
  const [documentNotes, setDocumentNotes] = useState<{ title: string; text: string } | null>(null);

  const { theme, toggleTheme } = useTheme();
  const store = useStudyStore();
  const preferredName = user && displayNames ? displayNames[user.id] : undefined;
  const displayName = displayUserName(user, preferredName);
  const displayProfile = useMemo(() => ({ ...store.profile, name: displayName }), [store.profile, displayName]);
  const library = useCourses(store.courses);
  const flashcards = useFlashcards();
  const planner = usePlanner();
  const [flashLink, setFlashLink] = useState<CourseLink | null>(null);
  const [handoutDocument, setHandoutDocument] = useState<string | null>(null);
  const consumeHandoutDocument = useCallback(() => setHandoutDocument(null), []);
  const navigate = useCallback((route: NavRoute) => {
    if (route !== 'flashcards') setFlashLink(null);
    setActiveRoute(route);
  }, []);
  const [links, setLinks] = useState<Record<'chat' | 'summarizer' | 'quiz', CourseLink | null>>({
    chat: null, summarizer: null, quiz: null,
  });
  const [chatThreadId, setChatThreadId] = useState<string | null>(null);
  const link = useMemo(() => validLink(activeRoute === 'dashboard' || activeRoute === 'planner' || activeRoute === 'documents' ? null : activeRoute === 'flashcards' ? flashLink : links[activeRoute], library.courses),
    [activeRoute, links, flashLink, library.courses]);
  const tracking = useStudyProgress(activeRoute === 'planner' || activeRoute === 'documents' ? 'dashboard' : activeRoute, link);
  const { recordChatActivity, recordSummary: saveSummary, recordQuizAttempt, setChatThreads } = store;
  const { complete, recordSummary: trackSummary, recordQuiz: trackQuiz, recordActivity } = tracking;
  const setLink = useCallback((value: CourseLink | null) => {
    if (activeRoute === 'dashboard' || activeRoute === 'flashcards' || activeRoute === 'planner' || activeRoute === 'documents') return;
    setLinks((prev) => ({ ...prev, [activeRoute]: value }));
    if (activeRoute === 'chat' && chatThreadId) {
      setChatThreads((prev) => prev.map((t) => t.id === chatThreadId ? { ...t, course: value ?? undefined } : t));
    }
  }, [activeRoute, chatThreadId, setChatThreads]);
  const selectChatThread = useCallback((id: string | null, course?: CourseLink) => {
    setChatThreadId(id);
    setLinks((prev) => ({ ...prev, chat: course ?? null }));
  }, []);
  const recordChat = useCallback((title: string, subject: string, id: string) => {
    complete();
    recordChatActivity(title, subject);
    recordActivity('chat', id, title, link);
  }, [complete, recordChatActivity, recordActivity, link]);
  const recordSummary = useCallback((summary: SummaryResult) => {
    const linked = { ...summary, course: link ?? undefined };
    trackSummary(summary.id);
    recordActivity('summarizer', summary.id, summary.title, link);
    saveSummary(linked);
  }, [trackSummary, saveSummary, recordActivity, link]);
  const recordQuiz = useCallback((attempt: QuizAttempt) => {
    const linked = { ...attempt, course: link ?? undefined };
    trackQuiz(attempt);
    recordActivity('quiz', attempt.id, attempt.quizTitle, link, attempt.scorePercent);
    recordQuizAttempt(linked);
  }, [trackQuiz, recordQuizAttempt, recordActivity, link]);
  const studyCourse = useCallback((course: CourseLink) => {
    const selected = library.courses.find((c) => c.id === course.courseId);
    if (!selected) return;
    const subject = selected.subjects.find((s) => s.id === course.subjectId);
    setChatThreads((prev) => [{
      id: crypto.randomUUID(), title: subject?.name ?? selected.name,
      subject: subject?.name ?? selected.name, course, mode: store.profile.preferredTutorMode,
      updatedAt: 'Just now', messages: [],
    }, ...prev]);
    setLinks((prev) => ({ ...prev, chat: course }));
    setActiveRoute('chat');
  }, [library.courses, setChatThreads, store.profile.preferredTutorMode]);

  // Settings form drafts
  const [draftName, setDraftName] = useState(displayName);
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
    setDraftName(displayName);
    setDraftMajor(store.profile.major);
    setDraftGoal(String(store.profile.dailyGoalMinutes));
    setDraftTutorMode(store.profile.preferredTutorMode);
    setSettingsOpen(true);
  };

  const handleSaveSettings = (e: FormEvent) => {
    e.preventDefault();
    const goalNum = Math.max(15, Math.min(480, Number(draftGoal) || 120));
    if (user) setDisplayNames((prev) => ({ ...prev, [user.id]: draftName.trim() }));
    store.setProfile({
      ...store.profile,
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

  const handleQuizFromNote = useCallback((title: string, text: string, course?: CourseLink, documentId?: string) => {
    setPrefilledQuizNotes(documentId ? null : { title, text });
    setHandoutDocument(documentId ?? null);
    setLinks((prev) => ({ ...prev, quiz: course ?? null }));
    setActiveRoute('quiz');
  }, []);

  function startPlannedTask(task: PlanTask) {
    const course = validLink(task.course, library.courses);
    if (task.kind === 'flashcards') { setActiveRoute('flashcards'); return; }
    if (task.kind === 'quiz') {
      setLinks((prev) => ({ ...prev, quiz: course }));
      setActiveRoute('quiz'); return;
    }
    if (course) studyCourse(course);
    else setActiveRoute('chat');
    setPendingChatPrompt('Help me ' + task.title.charAt(0).toLowerCase() + task.title.slice(1) + '.');
  }

  function useDocument(action: DocumentAction, doc: StudyDocument, text: string) {
    const course = validLink(doc.course, library.courses);
    if (action === 'chat') {
      setChatThreads((prev) => [{ id: crypto.randomUUID(), title: doc.name.slice(0, 80), subject: 'Document study',
        updatedAt: 'Just now', mode: store.profile.preferredTutorMode, messages: [],
        course: course ?? undefined, documentIds: [doc.id] }, ...prev]);
      setLinks((prev) => ({ ...prev, chat: course }));
      setActiveRoute('chat');
    } else if (action === 'summary') {
      setDocumentNotes({ title: doc.name.slice(0, 120), text });
      setLinks((prev) => ({ ...prev, summarizer: course })); setActiveRoute('summarizer');
    } else {
      setHandoutDocument(doc.id);
      setLinks((prev) => ({ ...prev, quiz: course })); setActiveRoute('quiz');
    }
  }
  function saveDocumentCards(doc: StudyDocument, cards: GeneratedCard[]) {
    flashcards.change({ type: 'saveDeck', deck: { id: crypto.randomUUID(), name: doc.name,
      description: 'Generated from document', course: validLink(doc.course, library.courses) ?? undefined,
      cards: cards.map((c) => newCard(c.front, c.back)) } });
    setActiveRoute('flashcards'); pushToast('Document flashcard deck saved', 'success');
  }
  const consumeDocumentNotes = useCallback(() => setDocumentNotes(null), []);

  const consumePendingPrompt = useCallback(() => setPendingChatPrompt(null), []);
  const consumePrefilledNotes = useCallback(() => setPrefilledQuizNotes(null), []);

  return (
    <>
      <AppShell
        activeRoute={activeRoute}
        onNavigate={navigate}
        theme={theme}
        onToggleTheme={toggleTheme}
        profile={displayProfile}
        userEmail={user?.email}
        stats={tracking.stats}
        savedSummariesCount={store.savedSummaries.length}
        quizAttemptsCount={tracking.stats.quizzesCompleted}
        chatThreadsCount={store.chatThreads.length}
        onOpenSettings={openSettings}
        flushContent={activeRoute === 'chat'}
      >
        {activeRoute === 'dashboard' && (
          <DashboardPage
            profile={displayProfile}
            stats={tracking.stats}
            totalMinutes={tracking.stats.totalMinutes}
            sessions={tracking.progress.sessions}
            courses={library.courses}
            progress={tracking.progress}
            flashcards={flashcards.library}
            planner={planner.planner}
            quizzes={store.quizAttempts}
            onCourseChange={library.change}
            onStudyCourse={studyCourse}
            tasks={store.tasks}
            onNavigate={navigate}
            onToggleTask={store.toggleTask}
            onAddTask={(title, subject) => {
              store.addTask(title, subject);
              pushToast('Task added to checklist', 'success');
            }}
            onDeleteTask={store.deleteTask}
          />
        )}

        {activeRoute !== 'dashboard' && activeRoute !== 'flashcards' && activeRoute !== 'planner' && activeRoute !== 'documents' && activeRoute !== 'quiz' && <CoursePicker courses={library.courses} value={link} onChange={setLink} />}

        {activeRoute === 'documents' && <DocumentsPage courses={library.courses} onUse={useDocument} onCards={saveDocumentCards} />}

        {activeRoute === 'planner' && <PlannerPage planner={planner.planner} update={planner.update}
          storageError={planner.storageError} courses={library.courses} flashcards={flashcards.library}
          quizzes={store.quizAttempts} progress={tracking.progress} daily={store.profile.dailyGoalMinutes}
          setDaily={(dailyGoalMinutes) => store.setProfile({ ...store.profile, dailyGoalMinutes })} onStart={startPlannedTask} />}

        {activeRoute === 'flashcards' && <FlashcardsPage library={flashcards.library} change={flashcards.change}
          courses={library.courses} summaries={store.savedSummaries} storageError={flashcards.storageError} onStudyLink={setFlashLink} />}

        {activeRoute === 'chat' && (
          <ChatPage
            threads={store.chatThreads}
            onThreadsChange={store.setChatThreads}
            userName={displayName}
            defaultMode={store.profile.preferredTutorMode}
            pendingPrompt={pendingChatPrompt}
            onConsumePendingPrompt={consumePendingPrompt}
            onChatActivity={recordChat}
            course={link}
            onSelectThread={selectChatThread}
            onToast={pushToast}
            onSendToSummarizer={() => {
              setLinks((prev) => ({ ...prev, summarizer: link }));
              setActiveRoute('summarizer');
            }}
          />
        )}

        {activeRoute === 'summarizer' && (
          <SummarizerPage
            documentNotes={documentNotes}
            onConsumeDocumentNotes={consumeDocumentNotes}
            savedSummaries={store.savedSummaries}
            course={link}
            onRecordSummary={recordSummary}
            onDeleteSummary={store.deleteSummary}
            onGenerateQuizFromNote={handleQuizFromNote}
            onAskTutorAboutNote={(noteTitle, course) => {
              if (course && validLink(course, library.courses)) studyCourse(course);
              handleStartTopicChat(`Break down the key concepts from "${noteTitle}" with an analogy`);
            }}
            onToast={pushToast}
          />
        )}

        {activeRoute === 'quiz' && (
          <QuizPage
            courses={library.courses}
            course={link}
            onCourseChange={setLink}
            handoutDocument={handoutDocument}
            onConsumeHandout={consumeHandoutDocument}
            attempts={store.quizAttempts}
            prefilledNotes={prefilledQuizNotes}
            onConsumePrefilledNotes={consumePrefilledNotes}
            onRecordAttempt={recordQuiz}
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
            {user?.email && <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 5, overflowWrap: 'anywhere' }}>
              Signed in as {user.email}. Display name preferences are saved on this device.
            </p>}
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
              justifyContent: 'flex-end',
              gap: 10,
              paddingTop: 14,
              borderTop: '1px solid var(--border-subtle)',
              flexWrap: 'wrap',
            }}
          >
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
