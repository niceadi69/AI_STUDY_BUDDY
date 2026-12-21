import { useEffect, useState } from 'react';
import { SAMPLE_NOTES, TOPIC_QUIZ_BANK } from '../../data/sampleData.ts';
import { createQuizSession, formatDuration } from '../../services/quizEngine.ts';
import type {
  QuizAttempt,
  QuizDifficulty,
  QuizSession,
  QuizSourceMode,
} from '../../types/study.ts';
import { Badge } from '../ui/Badge.tsx';
import { Button } from '../ui/Button.tsx';
import { Card, CardHeader } from '../ui/Card.tsx';
import { BrainIcon, FileTextIcon, SparklesIcon, TrophyIcon } from '../ui/Icons.tsx';
import { QuizResults } from './QuizResults.tsx';
import { QuizRunner } from './QuizRunner.tsx';

interface QuizPageProps {
  attempts: QuizAttempt[];
  prefilledNotes: { title: string; text: string } | null;
  onConsumePrefilledNotes: () => void;
  onRecordAttempt: (attempt: QuizAttempt) => void;
  onAskTutor: (prompt: string) => void;
  onToast: (text: string, variant?: 'success' | 'info' | 'warning' | 'error') => void;
}

const TOPICS = Object.keys(TOPIC_QUIZ_BANK);

type QuizView = 'setup' | 'running' | 'results';

export function QuizPage({
  attempts,
  prefilledNotes,
  onConsumePrefilledNotes,
  onRecordAttempt,
  onAskTutor,
  onToast,
}: QuizPageProps) {
  const [view, setView] = useState<QuizView>('setup');
  const [sourceMode, setSourceMode] = useState<QuizSourceMode>(() => (prefilledNotes ? 'notes' : 'topic'));
  const [topic, setTopic] = useState(TOPICS[0]);
  const [notesTitle, setNotesTitle] = useState(() => prefilledNotes?.title ?? SAMPLE_NOTES[0].title);
  const [notesText, setNotesText] = useState(() => prefilledNotes?.text ?? SAMPLE_NOTES[0].content);
  const [difficulty, setDifficulty] = useState<QuizDifficulty>('medium');
  const [questionCount, setQuestionCount] = useState(5);

  const [session, setSession] = useState<QuizSession | null>(null);
  const [lastAnswers, setLastAnswers] = useState<Record<string, number>>({});
  const [lastDuration, setLastDuration] = useState(0);

  useEffect(() => {
    if (prefilledNotes) {
      onConsumePrefilledNotes();
      onToast(`Loaded "${prefilledNotes.title}" for quiz generation`, 'info');
    }
  }, [onConsumePrefilledNotes, onToast, prefilledNotes]);

  const handleStartQuiz = () => {
    if (sourceMode === 'notes' && notesText.trim().split(/\s+/).filter(Boolean).length < 20) {
      onToast('Paste at least 20 words of notes to build a custom quiz', 'warning');
      return;
    }
    const created = createQuizSession({
      sourceMode,
      topic,
      notesText,
      notesTitle,
      questionCount,
      difficulty,
    });
    setSession(created);
    setLastAnswers({});
    setLastDuration(0);
    setView('running');
  };

  const handleComplete = (answers: Record<string, number>, durationSeconds: number) => {
    if (!session) return;
    setLastAnswers(answers);
    setLastDuration(durationSeconds);

    const correctCount = session.questions.filter((q) => answers[q.id] === q.correctIndex).length;
    const scorePercent = Math.round((correctCount / Math.max(1, session.questions.length)) * 100);

    onRecordAttempt({
      id: `qa-${Date.now()}`,
      quizTitle: session.title,
      subject: session.subject,
      difficulty: session.difficulty,
      scorePercent,
      correctCount,
      totalQuestions: session.questions.length,
      durationSeconds,
      completedAt: 'Just now',
    });

    setView('results');
    onToast(`Quiz complete! You scored ${scorePercent}%`, 'success');
  };

  const handleRetryMissed = () => {
    if (!session) return;
    const missedQuestions = session.questions.filter((q) => lastAnswers[q.id] !== q.correctIndex);
    if (missedQuestions.length === 0) return;
    setSession({
      ...session,
      id: `quiz-retry-${Date.now()}`,
      title: `${session.title} (Missed Review)`,
      questions: missedQuestions,
    });
    setLastAnswers({});
    setView('running');
  };

  if (view === 'running' && session) {
    return (
      <QuizRunner
        session={session}
        onComplete={handleComplete}
        onExit={() => setView('setup')}
      />
    );
  }

  if (view === 'results' && session) {
    return (
      <QuizResults
        session={session}
        answers={lastAnswers}
        durationSeconds={lastDuration}
        onRetryAll={() => {
          setLastAnswers({});
          setView('running');
        }}
        onRetryMissed={handleRetryMissed}
        onNewQuiz={() => setView('setup')}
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
          subtitle="Choose a curated topic bank or paste your own lecture notes"
          action={<Badge variant="accent">Interactive</Badge>}
        />

        {/* Source mode toggle */}
        <div>
          <div className="field-label">Question Source</div>
          <div className="segmented" style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
            <button
              type="button"
              className={`segmented-item ${sourceMode === 'topic' ? 'active' : ''}`}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}
              onClick={() => setSourceMode('topic')}
            >
              <BrainIcon size={15} />
              Topic Bank
            </button>
            <button
              type="button"
              className={`segmented-item ${sourceMode === 'notes' ? 'active' : ''}`}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}
              onClick={() => setSourceMode('notes')}
            >
              <FileTextIcon size={15} />
              From My Notes
            </button>
          </div>
        </div>

        {sourceMode === 'topic' ? (
          <div>
            <div className="field-label">Select Subject</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
              {TOPICS.map((t) => {
                const isActive = topic === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTopic(t)}
                    style={{
                      padding: '13px 14px',
                      borderRadius: 'var(--radius-md)',
                      border: `1.5px solid ${isActive ? 'var(--accent-primary)' : 'var(--border-default)'}`,
                      background: isActive ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                      color: isActive ? 'var(--accent-text)' : 'var(--text-primary)',
                      textAlign: 'left',
                      transition: 'all var(--transition-fast)',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>{t}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                      {TOPIC_QUIZ_BANK[t].length} curated items
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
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
                placeholder="e.g., Biology Chapter 4"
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
                placeholder="Paste paragraphs from your notes to automatically build fill-in-the-blank and true/false questions..."
              />
            </div>
          </div>
        )}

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
              {[5, 8, 10].map((count) => (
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

        <Button variant="primary" size="lg" onClick={handleStartQuiz}>
          <SparklesIcon size={17} />
          Generate & Start Quiz
        </Button>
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
