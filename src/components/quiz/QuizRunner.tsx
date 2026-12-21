import { useEffect, useState } from 'react';
import { formatDuration } from '../../services/quizEngine.ts';
import type { PublicQuiz, QuizAnswer } from '../../services/quizApi.ts';
import { Badge } from '../ui/Badge.tsx';
import { Button } from '../ui/Button.tsx';
import { Card } from '../ui/Card.tsx';
import {
  ArrowRightIcon,
  ClockIcon,
  CloseIcon,
} from '../ui/Icons.tsx';
import { ProgressBar } from '../ui/ProgressBar.tsx';

interface QuizRunnerProps {
  session: PublicQuiz;
  submitting: boolean;
  error: string | null;
  onComplete: (answers: Record<string, QuizAnswer>, durationSeconds: number) => void;
  onExit: () => void;
}

const OPTION_KEYS = ['A', 'B', 'C', 'D'];

export function QuizRunner({ session, onComplete, onExit, submitting, error }: QuizRunnerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, QuizAnswer>>({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const question = session.questions[currentIndex];
  const selectedOption = answers[question.id];
  const isAnswered = selectedOption !== undefined && (typeof selectedOption !== 'string' || !!selectedOption.trim());
  const isLast = currentIndex === session.questions.length - 1;
  const progressPct = ((currentIndex + (isAnswered ? 1 : 0)) / session.questions.length) * 100;

  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleSelect = (optionIndex: number) => {
    if (submitting) return;
    setAnswers((prev) => ({ ...prev, [question.id]: optionIndex }));
  };

  const handleNext = () => {
    if (!isLast) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      onComplete(answers, Math.max(1, elapsedSeconds));
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (submitting || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLButtonElement) return;
      const num = Number(e.key);
      if (question.type !== 'short' && num >= 1 && num <= question.options.length) {
        setAnswers((prev) => ({ ...prev, [question.id]: num - 1 }));
      } else if (e.key === 'Enter' && answers[question.id] !== undefined) {
        if (currentIndex < session.questions.length - 1) {
          setCurrentIndex((prev) => prev + 1);
        } else {
          onComplete(answers, Math.max(1, elapsedSeconds));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [answers, currentIndex, elapsedSeconds, submitting, onComplete, question, session.questions.length]);

  return (
    <div style={{ maxWidth: 780, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }} className="animate-fade-in">
      {/* Top bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Badge variant="accent">{session.subject}</Badge>
          <Badge variant="neutral" className="tabular-nums">
            Q {currentIndex + 1} / {session.questions.length}
          </Badge>
          <span
            className="tabular-nums"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)' }}
          >
            <ClockIcon size={14} />
            {formatDuration(elapsedSeconds)}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Review after submission</span>
          <Button variant="ghost" size="sm" onClick={onExit} disabled={submitting}>
            <CloseIcon size={15} />
            Exit
          </Button>
        </div>
      </div>

      <ProgressBar value={progressPct} color="var(--accent-primary)" height={8} />

      {/* Question Card */}
      <Card style={{ padding: '28px 28px 24px', display: 'flex', flexDirection: 'column', gap: 20 }} className="animate-scale-in" key={question.id}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <Badge variant={question.options.length === 2 ? 'info' : 'neutral'}>
              {question.type === 'short' ? 'Short Answer' : question.options.length === 2 ? 'True / False' : 'Multiple Choice'}
            </Badge>
            <Badge variant={session.difficulty === 'hard' ? 'danger' : session.difficulty === 'medium' ? 'warning' : 'success'}>
              {session.difficulty}
            </Badge>
          </div>
          <h2 style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.4 }}>{question.prompt}</h2>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {question.type === 'short' && <textarea className="textarea" rows={3} maxLength={500}
            aria-label="Your short answer" value={typeof selectedOption === 'string' ? selectedOption : ''}
            disabled={submitting} onChange={(e) => setAnswers((prev) => ({ ...prev, [question.id]: e.target.value }))} />}
          {question.options.map((opt, idx) => {
            const isSelected = selectedOption === idx;
            const stateClass = isSelected ? 'selected' : '';

            return (
              <button
                key={idx}
                type="button"
                className={`quiz-option ${stateClass}`}
                disabled={submitting}
                onClick={() => handleSelect(idx)}
              >
                <span className="quiz-option-key">{OPTION_KEYS[idx] ?? idx + 1}</span>
                <span style={{ flex: 1, fontSize: 14.5, lineHeight: 1.45, color: 'var(--text-primary)', fontWeight: isSelected ? 600 : 500 }}>
                  {opt}
                </span>
              </button>
            );
          })}
        </div>

        {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            paddingTop: 10,
            borderTop: '1px solid var(--border-subtle)',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
            {question.type === 'short' ? 'Enter a concise answer.' : `Tip: Press keys 1–${question.options.length} to answer, Enter for next`}
          </span>
          <div style={{ display: 'flex', gap: 10 }}>
            {currentIndex > 0 && (
              <Button variant="secondary" disabled={submitting} onClick={() => setCurrentIndex((prev) => prev - 1)}>
                Previous
              </Button>
            )}
            <Button variant="primary" disabled={!isAnswered || submitting} onClick={handleNext}>
              {submitting ? 'Submitting…' : isLast ? 'Finish & See Score' : 'Next Question'}
              <ArrowRightIcon size={16} />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
