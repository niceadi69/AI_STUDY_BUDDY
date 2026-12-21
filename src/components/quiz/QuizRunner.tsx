import { useEffect, useState } from 'react';
import { formatDuration } from '../../services/quizEngine.ts';
import type { QuizSession } from '../../types/study.ts';
import { Badge } from '../ui/Badge.tsx';
import { Button } from '../ui/Button.tsx';
import { Card } from '../ui/Card.tsx';
import {
  ArrowRightIcon,
  CheckCircleIcon,
  ClockIcon,
  CloseIcon,
  XCircleIcon,
} from '../ui/Icons.tsx';
import { ProgressBar } from '../ui/ProgressBar.tsx';

interface QuizRunnerProps {
  session: QuizSession;
  onComplete: (answers: Record<string, number>, durationSeconds: number) => void;
  onExit: () => void;
}

const OPTION_KEYS = ['A', 'B', 'C', 'D'];

export function QuizRunner({ session, onComplete, onExit }: QuizRunnerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [instantFeedback, setInstantFeedback] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const question = session.questions[currentIndex];
  const selectedOption = answers[question.id];
  const isAnswered = selectedOption !== undefined;
  const isLast = currentIndex === session.questions.length - 1;
  const progressPct = ((currentIndex + (isAnswered ? 1 : 0)) / session.questions.length) * 100;

  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleSelect = (optionIndex: number) => {
    if (instantFeedback && isAnswered) return;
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
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const num = Number(e.key);
      if (num >= 1 && num <= question.options.length) {
        if (!(instantFeedback && answers[question.id] !== undefined)) {
          setAnswers((prev) => ({ ...prev, [question.id]: num - 1 }));
        }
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
  }, [answers, currentIndex, elapsedSeconds, instantFeedback, onComplete, question, session.questions.length]);

  const showReveal = instantFeedback && isAnswered;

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
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12.5,
              color: 'var(--text-muted)',
              cursor: 'pointer',
              userSelect: 'none',
            }}
          >
            <input
              type="checkbox"
              checked={instantFeedback}
              onChange={(e) => setInstantFeedback(e.target.checked)}
              style={{ accentColor: 'var(--accent-primary)' }}
            />
            Instant feedback
          </label>
          <Button variant="ghost" size="sm" onClick={onExit}>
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
            <Badge variant={question.type === 'tf' ? 'info' : 'neutral'}>
              {question.type === 'tf' ? 'True / False' : 'Multiple Choice'}
            </Badge>
            <Badge variant={question.difficulty === 'hard' ? 'danger' : question.difficulty === 'medium' ? 'warning' : 'success'}>
              {question.difficulty}
            </Badge>
          </div>
          <h2 style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.4 }}>{question.prompt}</h2>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {question.options.map((opt, idx) => {
            const isSelected = selectedOption === idx;
            const isCorrect = idx === question.correctIndex;
            let stateClass = '';
            if (showReveal) {
              if (isCorrect) stateClass = 'correct';
              else if (isSelected) stateClass = 'incorrect';
            } else if (isSelected) {
              stateClass = 'selected';
            }

            return (
              <button
                key={idx}
                type="button"
                className={`quiz-option ${stateClass}`}
                disabled={showReveal}
                onClick={() => handleSelect(idx)}
              >
                <span className="quiz-option-key">{OPTION_KEYS[idx] ?? idx + 1}</span>
                <span style={{ flex: 1, fontSize: 14.5, lineHeight: 1.45, color: 'var(--text-primary)', fontWeight: isSelected ? 600 : 500 }}>
                  {opt}
                </span>
                {showReveal && isCorrect && (
                  <span style={{ color: 'var(--success)', display: 'flex', flexShrink: 0 }}>
                    <CheckCircleIcon size={20} />
                  </span>
                )}
                {showReveal && isSelected && !isCorrect && (
                  <span style={{ color: 'var(--danger)', display: 'flex', flexShrink: 0 }}>
                    <XCircleIcon size={20} />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {showReveal && (
          <div
            className="animate-slide-up"
            style={{
              padding: '14px 16px',
              borderRadius: 'var(--radius-md)',
              background: selectedOption === question.correctIndex ? 'var(--success-soft)' : 'var(--danger-soft)',
              border: `1px solid ${selectedOption === question.correctIndex ? 'var(--success-border)' : 'var(--danger-border)'}`,
            }}
          >
            <div
              style={{
                fontWeight: 700,
                fontSize: 13.5,
                color: selectedOption === question.correctIndex ? 'var(--success)' : 'var(--danger)',
                marginBottom: 4,
              }}
            >
              {selectedOption === question.correctIndex ? 'Correct!' : 'Not quite — here’s why:'}
            </div>
            <p style={{ fontSize: 13.5, lineHeight: 1.55, color: 'var(--text-primary)' }}>
              {question.explanation}
            </p>
          </div>
        )}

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
            Tip: Press keys 1–{question.options.length} to answer, Enter for next
          </span>
          <div style={{ display: 'flex', gap: 10 }}>
            {currentIndex > 0 && (
              <Button variant="secondary" onClick={() => setCurrentIndex((prev) => prev - 1)}>
                Previous
              </Button>
            )}
            <Button variant="primary" disabled={!isAnswered} onClick={handleNext}>
              {isLast ? 'Finish & See Score' : 'Next Question'}
              <ArrowRightIcon size={16} />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
