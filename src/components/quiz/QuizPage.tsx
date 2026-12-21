import { useEffect, useRef, useState } from 'react';
import { formatDuration } from '../../services/quizEngine.ts';
import { generateQuiz, submitQuiz, retryQuiz, type PublicQuiz, type GradedQuiz, type QuizAnswer } from '../../services/quizApi.ts';
import type {
  QuizAttempt,
  QuizDifficulty,
  QuizSourceMode,
} from '../../types/study.ts';
import { Badge } from '../ui/Badge.tsx';
import { Button } from '../ui/Button.tsx';
import { Card, CardHeader } from '../ui/Card.tsx';
import { FileTextIcon, SparklesIcon, TrophyIcon } from '../ui/Icons.tsx';
import { QuizResults } from './QuizResults.tsx';
import { QuizRunner } from './QuizRunner.tsx';
import { HandoutQuiz } from './HandoutQuiz.tsx';
import { CoursePicker } from '../courses/CoursePicker.tsx';
import type { Course, CourseLink } from '../../services/courses.ts';

interface QuizPageProps {
  courses: Course[];
  course: CourseLink | null;
  onCourseChange: (course: CourseLink | null) => void;
  handoutDocument: string | null;
  onConsumeHandout: () => void;
  attempts: QuizAttempt[];
  prefilledNotes: { title: string; text: string } | null;
  onConsumePrefilledNotes: () => void;
  onRecordAttempt: (attempt: QuizAttempt) => void;
  onAskTutor: (prompt: string) => void;
  onToast: (text: string, variant?: 'success' | 'info' | 'warning' | 'error') => void;
}

type QuizView = 'setup' | 'running' | 'results';

export function QuizPage({
  courses, course, onCourseChange, handoutDocument, onConsumeHandout,
  attempts,
  prefilledNotes,
  onConsumePrefilledNotes,
  onRecordAttempt,
  onAskTutor,
  onToast,
}: QuizPageProps) {
  const [view, setView] = useState<QuizView>('setup');
  const [sourceMode, setSourceMode] = useState<QuizSourceMode>(() => handoutDocument ? 'handout' : 'notes');
  const [lastHandout, setLastHandout] = useState<string | null>(null);
  const [notesTitle, setNotesTitle] = useState(() => prefilledNotes?.title ?? '');
  const [notesText, setNotesText] = useState(() => prefilledNotes?.text ?? '');
  const [difficulty, setDifficulty] = useState<QuizDifficulty>('medium');
  const [questionCount, setQuestionCount] = useState(5);

  const [session, setSession] = useState<PublicQuiz | null>(null);
  const [lastAnswers, setLastAnswers] = useState<Record<string, QuizAnswer>>({});
  const [graded, setGraded] = useState<GradedQuiz | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (prefilledNotes) {
      onConsumePrefilledNotes();
      onToast('Loaded "' + prefilledNotes.title + '" for quiz generation', 'info');
    }
  }, [onConsumePrefilledNotes, onToast, prefilledNotes]);

  const runRequest = async (action: (signal: AbortSignal) => Promise<void>) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(null);
    try {
      await action(controller.signal);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Quiz request failed. Please try again.');
    } finally {
      if (request.current === controller) request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  };

  const handleStartQuiz = () => {
    if (sourceMode === 'handout') return;
    if (notesText.trim().length < 40 || notesText.length > 24000 || notesTitle.trim().length > 120) {
      setError('Use 40–24,000 characters of notes and a title of at most 120 characters.');
      return;
    }
    void runRequest(async (signal) => {
      const created = await generateQuiz({ notes: notesText, title: notesTitle, difficulty, questionCount }, signal);
      setSession(created);
      setLastAnswers({});
      setGraded(null);
      setView('running');
    });
  };

  const handleComplete = (answers: Record<string, QuizAnswer>, durationSeconds: number) => {
    if (!session) return;
    void runRequest(async (signal) => {
      const result = await submitQuiz(session, answers, durationSeconds, signal);
      setLastAnswers(answers);
      setGraded(result);
      onRecordAttempt({
        id: 'qa-' + Date.now(), quizTitle: result.title, subject: result.subject,
        difficulty: result.difficulty === 'mixed' ? 'medium' : result.difficulty, scorePercent: result.scorePercent,
        correctCount: result.correctCount, totalQuestions: result.totalQuestions,
        durationSeconds: result.durationSeconds, completedAt: 'Just now',
      });
      setView('results');
      onToast('Quiz complete! You scored ' + result.scorePercent + '%', 'success');
    });
  };

  const handleRetry = (missedOnly: boolean) => {
    if (!session) return;
    void runRequest(async (signal) => {
      const next = await retryQuiz(session, lastAnswers, missedOnly, signal);
      setSession(next);
      setLastAnswers({});
      setGraded(null);
      setView('running');
    });
  };

  if (view === 'running' && session) {
    return (
      <QuizRunner
        session={session}
        submitting={busy}
        error={error}
        onComplete={handleComplete}
        onExit={() => { setError(null); setView('setup'); }}
      />
    );
  }

  if (view === 'results' && session && graded) {
    return (
      <QuizResults
        result={graded}
        busy={busy}
        error={error}
        onRetryAll={() => handleRetry(false)}
        onRetryMissed={() => handleRetry(true)}
        onNewQuiz={() => { setError(null); setView('setup'); }}
        onAskTutor={onAskTutor}
      />
    );
  }

  return (
    <div className="grid-split" style={{ alignItems: 'start' }}>
      {/* Left: Quiz Builder */}
      <Card style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }} className="animate-slide-up">
        <CardHeader
          title="Build Your Practice Quiz"
          subtitle="Paste your notes or use a course handout"
          action={<Badge variant="accent">Interactive</Badge>}
        />

        {/* Source mode toggle */}
        <div>
          <div className="field-label">Question Source</div>
          <div className="handout-source-toggle">
            <button
              type="button"
              className={`segmented-item ${sourceMode === 'notes' ? 'active' : ''}`}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}
              onClick={() => { setSourceMode('notes'); setQuestionCount(5); setError(null); }}
            >
              <FileTextIcon size={15} />
              From My Notes
            </button>
            <button type="button" className={`segmented-item ${sourceMode === 'handout' ? 'active' : ''}`}
              onClick={() => { setSourceMode('handout'); setError(null); }}>
              Course Handout
            </button>
          </div>
        </div>

        {sourceMode === 'handout' ? <HandoutQuiz courses={courses} course={course} onCourseChange={onCourseChange}
          initialDocument={lastHandout ?? handoutDocument} onConsumeDocument={onConsumeHandout}
          onStart={(quiz, documentId) => { setLastHandout(documentId); setSession(quiz); setLastAnswers({}); setGraded(null); setView('running'); }} /> : <>
        <CoursePicker courses={courses} value={course} onChange={onCourseChange} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label className="field-label" htmlFor="quiz-notes-title">
                Quiz Title
              </label>
              <input
                id="quiz-notes-title"
                className="input"
                value={notesTitle}
                onChange={(e) => setNotesTitle(e.target.value)}
                placeholder="Optional quiz title"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="quiz-notes-text">
                Paste Study Notes
              </label>
              <textarea
                id="quiz-notes-text"
                className="textarea"
                rows={7}
                value={notesText}
                onChange={(e) => setNotesText(e.target.value)}
                placeholder="Paste paragraphs from your notes to generate multiple-choice questions..."
              />
            </div>
          </div>

        {/* Difficulty + Count */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
          <div>
            <div className="field-label">Difficulty</div>
            <div className="segmented" style={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)' }}>
              {(['easy', 'medium', 'hard'] as QuizDifficulty[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  className={`segmented-item ${difficulty === lvl ? 'active' : ''}`}
                  style={{ textTransform: 'capitalize' }}
                  onClick={() => setDifficulty(lvl)}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="field-label">Questions</div>
            <div className="segmented" style={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)' }}>
              {[5, 10, 15].map((count) => (
                <button
                  key={count}
                  type="button"
                  className={`segmented-item tabular-nums ${questionCount === count ? 'active' : ''}`}
                  onClick={() => setQuestionCount(count)}
                >
                  {count} Qs
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
        <Button variant="primary" size="lg" disabled={busy} onClick={handleStartQuiz}>
          <SparklesIcon size={17} />
          {busy ? 'Generating…' : 'Generate & Start Quiz'}
        </Button>
        </>}
      </Card>

      {/* Right: Recent History */}
      <Card style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }} className="animate-slide-up stagger-2">
        <CardHeader
          title="Recent Quiz History"
          subtitle="Track your scores and accuracy trends over time"
          action={<Badge variant="neutral">{attempts.length} attempts</Badge>}
        />

        {attempts.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
            Complete your first quiz to start building your mastery log.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {attempts.slice(0, 7).map((item) => {
              const badgeVariant =
                item.scorePercent >= 85
                  ? 'success'
                  : item.scorePercent >= 65
                    ? 'accent'
                    : 'warning';
              return (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 13,
                    padding: '13px 14px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-surface-muted)',
                  }}
                >
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 11,
                      background: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <TrophyIcon size={17} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 13.5,
                        fontWeight: 700,
                        color: 'var(--text-primary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.quizTitle}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                      {item.correctCount}/{item.totalQuestions} correct · {item.difficulty} ·{' '}
                      {formatDuration(item.durationSeconds)} · {item.completedAt}
                    </div>
                  </div>
                  <Badge variant={badgeVariant} className="tabular-nums">
                    {item.scorePercent}%
                  </Badge>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
