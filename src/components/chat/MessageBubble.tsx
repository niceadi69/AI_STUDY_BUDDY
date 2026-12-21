import { Fragment, useState, type ReactNode } from 'react';
import type { ChatMessage } from '../../types/study.ts';
import { CheckIcon, CopyIcon, RefreshIcon, SparklesIcon } from '../ui/Icons.tsx';

interface MessageBubbleProps {
  message: ChatMessage;
  userInitials: string;
  onCopy: (text: string) => void;
  onRegenerate?: () => void;
}

function renderInline(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**')) {
      return <strong key={idx}>{token.slice(2, -2)}</strong>;
    }
    if (token.startsWith('*') && token.endsWith('*')) {
      return <em key={idx}>{token.slice(1, -1)}</em>;
    }
    if (token.startsWith('`') && token.endsWith('`')) {
      return <code key={idx}>{token.slice(1, -1)}</code>;
    }
    return <Fragment key={idx}>{token}</Fragment>;
  });
}

function renderMarkdownLite(content: string): ReactNode {
  const codeSegments = content.split(/```(?:[a-zA-Z]*)\n?([\s\S]*?)```/g);
  const blocks: ReactNode[] = [];

  codeSegments.forEach((segment, segIdx) => {
    if (segIdx % 2 === 1) {
      blocks.push(
        <pre key={`code-${segIdx}`}>
          <code>{segment.trimEnd()}</code>
        </pre>,
      );
      return;
    }

    const lines = segment.split('\n');
    let listItems: string[] = [];
    let orderedItems: string[] = [];

    const flushLists = (keyPrefix: string) => {
      if (listItems.length > 0) {
        blocks.push(
          <ul key={`${keyPrefix}-ul`}>
            {listItems.map((item, i) => (
              <li key={i}>{renderInline(item)}</li>
            ))}
          </ul>,
        );
        listItems = [];
      }
      if (orderedItems.length > 0) {
        blocks.push(
          <ol key={`${keyPrefix}-ol`}>
            {orderedItems.map((item, i) => (
              <li key={i}>{renderInline(item)}</li>
            ))}
          </ol>,
        );
        orderedItems = [];
      }
    };

    lines.forEach((rawLine, lineIdx) => {
      const line = rawLine.trim();
      if (!line) {
        flushLists(`s${segIdx}-l${lineIdx}`);
        return;
      }
      if (line.startsWith('#### ')) {
        flushLists(`s${segIdx}-l${lineIdx}`);
        blocks.push(<h4 key={`h-${segIdx}-${lineIdx}`}>{renderInline(line.slice(5))}</h4>);
        return;
      }
      if (line.startsWith('> ')) {
        flushLists(`s${segIdx}-l${lineIdx}`);
        blocks.push(
          <blockquote key={`q-${segIdx}-${lineIdx}`}>{renderInline(line.slice(2))}</blockquote>,
        );
        return;
      }
      if (line.startsWith('- ')) {
        if (orderedItems.length > 0) flushLists(`s${segIdx}-l${lineIdx}`);
        listItems.push(line.slice(2));
        return;
      }
      const orderedMatch = line.match(/^\d+\.\s+(.*)$/);
      if (orderedMatch) {
        if (listItems.length > 0) flushLists(`s${segIdx}-l${lineIdx}`);
        orderedItems.push(orderedMatch[1]);
        return;
      }
      flushLists(`s${segIdx}-l${lineIdx}`);
      blocks.push(<p key={`p-${segIdx}-${lineIdx}`}>{renderInline(line)}</p>);
    });

    flushLists(`s${segIdx}-end`);
  });

  return <div className="md-content">{blocks}</div>;
}

export function MessageBubble({
  message,
  userInitials,
  onCopy,
  onRegenerate,
}: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === 'user';

  const handleCopy = () => {
    onCopy(message.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div
      className="animate-slide-up"
      style={{
        display: 'flex',
        flexDirection: isUser ? 'row-reverse' : 'row',
        alignItems: 'flex-start',
        gap: 11,
      }}
    >
      {/* Avatar */}
      <div
        style={{
          width: 34,
          height: 34,
          borderRadius: 11,
          background: isUser ? 'var(--bg-surface-hover)' : 'var(--accent-gradient)',
          color: isUser ? 'var(--text-primary)' : '#ffffff',
          border: isUser ? '1px solid var(--border-default)' : 'none',
          fontSize: 12,
          fontWeight: 700,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          boxShadow: isUser ? 'none' : 'var(--shadow-accent)',
        }}
      >
        {isUser ? userInitials : <SparklesIcon size={16} />}
      </div>

      {/* Bubble + meta */}
      <div
        style={{
          maxWidth: isUser ? 'min(76%, 600px)' : 'min(84%, 680px)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: isUser ? 'flex-end' : 'flex-start',
          gap: 5,
        }}
      >
        <div
          style={{
            padding: isUser ? '11px 16px' : '15px 18px',
            borderRadius: isUser ? '16px 4px 16px 16px' : '4px 16px 16px 16px',
            background: isUser
              ? 'var(--accent-gradient)'
              : message.isError
                ? 'var(--danger-soft)'
                : 'var(--bg-surface-muted)',
            color: isUser
              ? '#ffffff'
              : message.isError
                ? 'var(--danger)'
                : 'var(--text-primary)',
            border: isUser
              ? 'none'
              : `1px solid ${message.isError ? 'var(--danger-border)' : 'var(--border-subtle)'}`,
            boxShadow: isUser ? 'var(--shadow-accent)' : 'var(--shadow-xs)',
            width: 'fit-content',
          }}
        >
          {isUser ? (
            <p style={{ fontSize: 14, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{message.content}</p>
          ) : (
            renderMarkdownLite(message.content)
          )}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '0 4px',
            fontSize: 11,
            color: 'var(--text-subtle)',
            flexWrap: 'wrap',
          }}
        >
          <span>{message.timestamp}</span>
          {!isUser && message.mode && (
            <span style={{ textTransform: 'capitalize' }}>· {message.mode} mode</span>
          )}
          {!isUser && message.model && !message.isError && (
            <span>· {message.model}</span>
          )}
          {!isUser && (
            <>
              <button
                type="button"
                onClick={handleCopy}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: copied ? 'var(--success)' : 'var(--text-muted)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3,
                  fontSize: 11,
                  fontWeight: 600,
                  padding: '2px 5px',
                  borderRadius: 5,
                }}
              >
                {copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              {onRegenerate && (
                <button
                  type="button"
                  onClick={onRegenerate}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--text-muted)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                    fontSize: 11,
                    fontWeight: 600,
                    padding: '2px 5px',
                    borderRadius: 5,
                  }}
                >
                  <RefreshIcon size={11} />
                  Retry
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
