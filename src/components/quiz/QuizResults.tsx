import { formatDuration } from '../../services/quizEngine.ts';
import type { GradedQuiz } from '../../services/quizApi.ts';
import { Badge } from '../ui/Badge.tsx';
import { Button } from '../ui/Button.tsx';
import { Card } from '../ui/Card.tsx';
import {
  CheckCircleIcon,
  RefreshIcon,
  SparklesIcon,
  XCircleIcon,
} from '../ui/Icons.tsx';
import { ProgressRing } from '../ui/ProgressBar.tsx';

interface QuizResultsProps {
  result: GradedQuiz;
  busy: boolean;
  error: string | null;
  onRetryAll: () => void;
  onRetryMissed: () => void;
  onNewQuiz: () => void;
  onAskTutor: (prompt: string) => void;
}

export function QuizResults({
  result,
  busy,
  error,
  onRetryAll,
  onRetryMissed,
  onNewQuiz,
  onAskTutor,
}: QuizResultsProps) {
  const missed = result.results.filter((q) => !q.isCorrect);
  const { correctCount, scorePercent, durationSeconds, subject, difficulty } = result;

  const ringColor =
    scorePercent >= 85
      ? 'var(--success)'
      : scorePercent >= 65
        ? 'var(--accent-primary)'
        : 'var(--warning)';

  const verdict =
    scorePercent >= 90
      ? 'Outstanding mastery!'
      : scorePercent >= 75
        ? 'Strong session — almost locked in.'
        : scorePercent >= 55
          ? 'Good foundation! Review the missed items below.'
          : 'Great diagnostic run — focus on the explanations below.';

  return (
    <div style={{ maxWidth: 840, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }} className="animate-fade-in">
      <Card style={{ padding: 28, display: 'flex', alignItems: 'center', gap: 28, flexWrap: 'wrap' }}>
        <ProgressRing
          value={scorePercent}
          size={128}
          strokeWidth={11}
          color={ringColor}
          label={`${scorePercent}%`}
          sublabel={`${correctCount}/${result.totalQuestions}`}
        />

        <div style={{ flex: '1 1 280px' }}>
          <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
            <Badge variant="accent">{subject}</Badge>
            <Badge variant="neutral">{difficulty}</Badge>
            <Badge variant="info">Time {formatDuration(durationSeconds)}</Badge>
          </div>
          <h2 style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.025em' }}>{verdict}</h2>
          <p style={{ fontSize: 13.5, color: 'var(--text-muted)', marginTop: 6, lineHeight: 1.55 }}>
            You answered <strong>{correctCount}</strong> of <strong>{result.totalQuestions}</strong>{' '}
            questions correctly. Your dashboard mastery stats have been updated automatically.
          </p>
          <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
            {missed.length > 0 && (
              <Button variant="primary" disabled={busy} onClick={onRetryMissed}>
                <RefreshIcon size={15} />
                Retry {missed.length} Missed
              </Button>
            )}
            <Button variant={missed.length === 0 ? 'primary' : 'secondary'} disabled={busy} onClick={onRetryAll}>
              Retake Quiz
            </Button>
            <Button variant="secondary" disabled={busy} onClick={onNewQuiz}>
              New Quiz Setup
            </Button>
          </div>
          {busy && <p role="status">Preparing quiz…</p>}
          {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
        </div>
      </Card>

      {/* Detailed Review */}
      <Card style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <h3 style={{ fontSize: 16.5, fontWeight: 700 }}>Question-by-Question Review</h3>
          <Badge variant={missed.length === 0 ? 'success' : 'neutral'}>
            {missed.length === 0 ? 'Perfect score' : `${missed.length} to review`}
          </Badge>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {result.results.map((q, idx) => {
            const chosen = q.selectedIndex;
            const isRight = q.isCorrect;
            return (
              <div
                key={q.id}
                style={{
                  padding: '15px 16px',
                  borderRadius: 'var(--radius-md)',
                  border: `1px solid ${isRight ? 'var(--success-border)' : 'var(--danger-border)'}`,
                  background: isRight ? 'var(--success-soft)' : 'var(--danger-soft)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <span style={{ color: isRight ? 'var(--success)' : 'var(--danger)', display: 'flex', marginTop: 2 }}>
                    {isRight ? <CheckCircleIcon size={18} /> : <XCircleIcon size={18} />}
                  </span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                      {idx + 1}. {q.prompt}
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 5 }}>
                      Your answer:{' '}
                      <strong>{q.type === 'short' ? q.selectedText || 'Skipped' : chosen !== null ? q.options[chosen] : 'Skipped'}</strong>
                      {!isRight && (
                        <>
                          {' '}
                          · Correct: <strong>{q.type === 'short' ? q.correctAnswer : q.options[q.correctIndex]}</strong>
                        </>
                      )}
                    </div>
                    <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 5, lineHeight: 1.5 }}>
                      {q.explanation}
                    </p>
                    {!isRight && (
                      <button
                        type="button"
                        onClick={() => onAskTutor(`Explain this concept clearly: ${q.prompt}`)}
                        style={{
                          marginTop: 7,
                          border: 'none',
                          background: 'transparent',
                          color: 'var(--accent-text)',
                          fontSize: 12,
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          padding: 0,
                        }}
                      >
                        <SparklesIcon size={13} />
                        Ask AI Tutor to explain
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
