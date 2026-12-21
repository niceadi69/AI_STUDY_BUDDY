import { useEffect, useRef, type FormEvent, type KeyboardEvent } from 'react';
import type { TutorMode } from '../../types/study.ts';
import { Button } from '../ui/Button.tsx';
import { SendIcon } from '../ui/Icons.tsx';

interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled: boolean;
  mode: TutorMode;
  onModeChange: (mode: TutorMode) => void;
}

const MODES: { id: TutorMode; label: string }[] = [
  { id: 'tutor', label: 'Tutor' },
  { id: 'socratic', label: 'Socratic' },
  { id: 'exam', label: 'Exam Prep' },
  { id: 'quick', label: 'Quick' },
];

export function ChatComposer({
  value,
  onChange,
  onSubmit,
  disabled,
  mode,
  onModeChange,
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [value]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!disabled && value.trim()) onSubmit();
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!disabled && value.trim()) onSubmit();
  };

  return (
    <div
      style={{
        padding: '12px 18px 16px',
        borderTop: '1px solid var(--border-subtle)',
        background: 'var(--bg-surface)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 10,
          flexWrap: 'wrap',
        }}
      >
        <div className="segmented" role="group" aria-label="Tutor response style">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`segmented-item ${mode === m.id ? 'active' : ''}`}
              onClick={() => onModeChange(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
        <span style={{ fontSize: 11.5, color: 'var(--text-subtle)' }}>
          Enter to send · Shift+Enter for new line
        </span>
      </div>

      <form
        onSubmit={handleFormSubmit}
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          gap: 10,
          padding: '8px 8px 8px 14px',
          borderRadius: 'var(--radius-md)',
          border: '1.5px solid var(--border-default)',
          background: 'var(--bg-input)',
          transition: 'border-color var(--transition-fast), box-shadow var(--transition-fast)',
        }}
      >
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask Lumina to explain a concept, compare ideas, or build a study plan..."
          aria-label="Message AI tutor"
          style={{
            flex: 1,
            border: 'none',
            background: 'transparent',
            resize: 'none',
            outline: 'none',
            fontSize: 14,
            lineHeight: 1.5,
            maxHeight: 132,
            padding: '6px 0',
          }}
        />
        <Button
          type="submit"
          variant="primary"
          size="sm"
          disabled={disabled || !value.trim()}
          aria-label="Send message"
          style={{ height: 38, padding: '0 16px' }}
        >
          <SendIcon size={15} />
          Send
        </Button>
      </form>
    </div>
  );
}
