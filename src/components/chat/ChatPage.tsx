import { useEffect, useRef, useState } from 'react';
import {
  ChatApiError,
  fetchBackendHealth,
  sendChatToGroq,
  type BackendHealth,
} from '../../services/chatApi.ts';
import type { ChatMessage, ChatThread, TutorMode } from '../../types/study.ts';
import type { CourseLink } from '../../services/courses.ts';
import { listDocuments, type StudyDocument } from '../../services/documentsApi.ts';
import { Badge } from '../ui/Badge.tsx';
import { Button } from '../ui/Button.tsx';
import { Card } from '../ui/Card.tsx';
import {
  CloseIcon,
  FileTextIcon,
  MessageIcon,
  PlusIcon,
  RefreshIcon,
  SparklesIcon,
  TrashIcon,
} from '../ui/Icons.tsx';
import { ChatComposer } from './ChatComposer.tsx';
import { MessageBubble } from './MessageBubble.tsx';

interface ChatPageProps {
  threads: ChatThread[];
  onThreadsChange: (threads: ChatThread[] | ((prev: ChatThread[]) => ChatThread[])) => void;
  userName: string;
  defaultMode: TutorMode;
  pendingPrompt: string | null;
  onConsumePendingPrompt: () => void;
  onChatActivity: (threadTitle: string, subject: string, id: string) => void;
  course: CourseLink | null;
  onSelectThread: (id: string | null, course?: CourseLink) => void;
  onToast: (text: string, variant?: 'success' | 'info' | 'warning' | 'error') => void;
  onSendToSummarizer: () => void;
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function ChatPage({
  threads,
  onThreadsChange,
  userName,
  defaultMode,
  pendingPrompt,
  onConsumePendingPrompt,
  onChatActivity,
  course,
  onSelectThread,
  onToast,
  onSendToSummarizer,
}: ChatPageProps) {
  const [activeThreadId, setActiveThreadId] = useState<string>(threads[0]?.id ?? '');
  const [draft, setDraft] = useState(() => pendingPrompt ?? '');
  const [mode, setMode] = useState<TutorMode>(defaultMode);
  const [isTyping, setIsTyping] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [healthChecked, setHealthChecked] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? threads[0] ?? null;
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const documentIds = activeThread?.documentIds ?? [];
  const [documentError, setDocumentError] = useState('');
  useEffect(() => {
    let active = true;
    void listDocuments().then((r) => { if (active) setDocuments(r.documents); })
      .catch(() => { if (active) setDocumentError('Document library unavailable.'); });
    return () => { active = false; };
  }, []);
  function toggleDocument(id: string) {
    const next = documentIds.includes(id) ? documentIds.filter((x) => x !== id) : [...documentIds, id].slice(0, 3);
    if (activeThread) onThreadsChange((prev) => prev.map((t) => t.id === activeThread.id ? { ...t, documentIds: next } : t));
    else {
      const id = crypto.randomUUID();
      onThreadsChange((prev) => [{ id, title: 'Document study', subject: 'General', updatedAt: 'Just now',
        mode, messages: [], course: course ?? undefined, documentIds: next }, ...prev]);
      setActiveThreadId(id);
    }
  }
  useEffect(() => {
    onSelectThread(activeThread?.id ?? null, activeThread?.course);
  }, [activeThread?.id, activeThread?.course, onSelectThread]);

  const initials =
    userName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('') || 'ST';

  const checkHealth = () => {
    fetchBackendHealth().then((result) => {
      setHealth(result);
      setHealthChecked(true);
    });
  };

  useEffect(() => {
    let active = true;
    fetchBackendHealth().then((result) => {
      if (!active) return;
      setHealth(result);
      setHealthChecked(true);
    });
    return () => {
      active = false;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeThread?.messages.length, isTyping]);

  useEffect(() => {
    if (pendingPrompt) {
      onConsumePendingPrompt();
    }
  }, [pendingPrompt, onConsumePendingPrompt]);

  const handleCreateThread = () => {
    const newThread: ChatThread = {
      id: `thread-${Date.now()}`,
      title: 'New Study Session',
      subject: 'General',
      updatedAt: 'Just now',
      mode,
      course: course ?? undefined,
          documentIds,
      messages: [],
    };
    onThreadsChange((prev) => [newThread, ...prev]);
    setActiveThreadId(newThread.id);
    setErrorBanner(null);
    setDraft('');
  };

  const handleDeleteThread = (threadId: string) => {
    onThreadsChange((prev) => {
      const next = prev.filter((t) => t.id !== threadId);
      if (threadId === activeThreadId) {
        setActiveThreadId(next[0]?.id ?? '');
      }
      return next;
    });
    onToast('Conversation deleted', 'info');
  };

  const sendMessage = async (text: string, targetThreadId?: string, retryFromError = false) => {
    const clean = text.trim();
    if (!clean || isTyping) return;

    setErrorBanner(null);
    let threadId = targetThreadId ?? activeThread?.id;

    // Build history from existing non-error messages BEFORE appending the new user turn
    const existingMessages =
      (threadId ? threads.find((t) => t.id === threadId)?.messages : undefined) ?? [];

    const filteredExisting = retryFromError
      ? existingMessages.filter((m) => !m.isError)
      : existingMessages;

    // When retrying, avoid duplicating the last user message if it matches
    const historyBase =
      retryFromError &&
      filteredExisting.length > 0 &&
      filteredExisting[filteredExisting.length - 1].role === 'user' &&
      filteredExisting[filteredExisting.length - 1].content === clean
        ? filteredExisting.slice(0, -1)
        : filteredExisting;

    const historyPayload = historyBase
      .filter((m) => !m.isError && (m.role === 'user' || m.role === 'assistant'))
      .slice(-16)
      .map((m) => ({ role: m.role, content: m.content }));

    let derivedTitle = activeThread?.title ?? 'Study Session';
    const derivedSubject = activeThread?.subject ?? 'General';

    if (!threadId) {
      derivedTitle = clean.length > 36 ? `${clean.slice(0, 36)}…` : clean;
      const fresh: ChatThread = {
        id: `thread-${Date.now()}`,
        title: derivedTitle,
        subject: 'Study Chat',
        updatedAt: 'Just now',
        mode,
        course: course ?? undefined,
        messages: [
          {
            id: `u-${Date.now()}`,
            role: 'user',
            content: clean,
            timestamp: nowTimeLabel(),
          },
        ],
      };
      onThreadsChange((prev) => [fresh, ...prev]);
      setActiveThreadId(fresh.id);
      threadId = fresh.id;
    } else {
      const userMessage: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: clean,
        timestamp: nowTimeLabel(),
      };

      onThreadsChange((prev) =>
        prev.map((thread) => {
          if (thread.id !== threadId) return thread;
          const cleanedMessages = retryFromError
            ? thread.messages.filter((m) => !m.isError)
            : thread.messages;
          const alreadyEndsWithSameUser =
            retryFromError &&
            cleanedMessages.length > 0 &&
            cleanedMessages[cleanedMessages.length - 1].role === 'user' &&
            cleanedMessages[cleanedMessages.length - 1].content === clean;

          const shouldRename = thread.title === 'New Study Session' || cleanedMessages.length <= 1;
          derivedTitle = shouldRename
            ? clean.length > 36
              ? `${clean.slice(0, 36)}…`
              : clean
            : thread.title;

          return {
            ...thread,
            title: derivedTitle,
            mode,
            updatedAt: 'Just now',
            messages: alreadyEndsWithSameUser
              ? cleanedMessages
              : [...cleanedMessages, userMessage],
          };
        }),
      );
    }

    setDraft('');
    setIsTyping(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const requestMode = mode;

    try {
      const result = await sendChatToGroq(
        {
          message: clean,
          mode: requestMode,
          subject: derivedSubject,
          history: historyPayload,
          documentIds,
        },
        controller.signal,
      );

      const assistantMessage: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: result.reply + (result.documentNames?.length ? '\n\nDocuments consulted: ' + result.documentNames.join(', ') : ''),
        timestamp: nowTimeLabel(),
        mode: requestMode,
        model: result.model,
        provider: 'groq',
      };

      onThreadsChange((prev) =>
        prev.map((thread) =>
          thread.id === threadId
            ? {
                ...thread,
                updatedAt: 'Just now',
                messages: [...thread.messages, assistantMessage],
              }
            : thread,
        ),
      );
      setHealth({ ok: true, provider: 'groq', configured: true, model: result.model });
      setHealthChecked(true);
      onChatActivity(derivedTitle, derivedSubject, assistantMessage.id);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }

      const errorText =
        error instanceof ChatApiError
          ? error.message
          : 'Something went wrong while contacting the Groq backend. Please try again.';

      setErrorBanner(errorText);
      const errMessage: ChatMessage = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        content: `**Unable to get a reply from Groq:** ${errorText}`,
        timestamp: nowTimeLabel(),
        mode: requestMode,
        isError: true,
      };
      onThreadsChange((prev) =>
        prev.map((thread) =>
          thread.id === threadId
            ? { ...thread, updatedAt: 'Just now', messages: [...thread.messages, errMessage] }
            : thread,
        ),
      );
      onToast(errorText, 'error');
    } finally {
      setIsTyping(false);
    }
  };

  const handleRegenerate = () => {
    if (!activeThread || isTyping) return;
    const lastUser = [...activeThread.messages].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    void sendMessage(lastUser.content, activeThread.id, true);
  };

  const handleCopy = (content: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(content).catch(() => undefined);
    }
    onToast('Message copied to clipboard', 'success');
  };

  const statusBadge = !healthChecked ? (
    <Badge variant="neutral">Checking API…</Badge>
  ) : !health ? (
    <Badge variant="danger">Backend Offline</Badge>
  ) : !health.configured ? (
    <Badge variant="warning">API Key Needed</Badge>
  ) : (
    <Badge variant="success">Groq Live</Badge>
  );

  return (
    <div className="chat-layout animate-fade-in">
      {/* Left threads panel */}
      <Card className="chat-threads-panel">
        <div
          style={{
            padding: '14px 14px 12px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <span style={{ fontSize: 13.5, fontWeight: 700 }}>Conversations</span>
          <Button variant="primary" size="sm" onClick={handleCreateThread}>
            <PlusIcon size={14} />
            New
          </Button>
        </div>

        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          {threads.length === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
              No conversations yet. Start a new chat above.
            </div>
          ) : (
            threads.map((thread) => {
              const isSelected = activeThread?.id === thread.id;
              return (
                <div
                  key={thread.id}
                  onClick={() => {
                    setActiveThreadId(thread.id);
                    setErrorBanner(null);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveThreadId(thread.id);
                      setErrorBanner(null);
                    }
                  }}
                  style={{
                    padding: '10px 11px',
                    borderRadius: 'var(--radius-sm)',
                    border: `1px solid ${isSelected ? 'var(--accent-border)' : 'transparent'}`,
                    background: isSelected ? 'var(--accent-soft)' : 'transparent',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 9,
                    transition: 'all var(--transition-fast)',
                  }}
                >
                  <span
                    style={{
                      color: isSelected ? 'var(--accent-primary)' : 'var(--text-subtle)',
                      marginTop: 2,
                      display: 'flex',
                      flexShrink: 0,
                    }}
                  >
                    <MessageIcon size={15} />
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: isSelected ? 700 : 500,
                        color: isSelected ? 'var(--accent-text)' : 'var(--text-primary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {thread.title}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                      {thread.messages.length} msgs · {thread.updatedAt}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete conversation ${thread.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteThread(thread.id);
                    }}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--text-subtle)',
                      padding: 3,
                      borderRadius: 5,
                      display: 'flex',
                    }}
                  >
                    <TrashIcon size={13} />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div
          style={{
            padding: 12,
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface-muted)',
          }}
        >
          <Button
            variant="secondary"
            size="sm"
            style={{ width: '100%' }}
            onClick={onSendToSummarizer}
          >
            <FileTextIcon size={14} />
            Open Notes Summarizer
          </Button>
        </div>
      </Card>

      {/* Main chat conversation panel */}
      <Card className="chat-main-panel">
        {/* Chat header */}
        <div
          style={{
            padding: '13px 20px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                background: 'var(--accent-gradient)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <SparklesIcon size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 14.5,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {activeThread?.title ?? 'Lumina AI Tutor'}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                {health?.configured
                  ? `Powered by Groq · ${health.model} · Context-aware memory`
                  : 'Groq server integration · Set GROQ_API_KEY in server/.env'}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {statusBadge}
            {healthChecked && (!health || !health.configured) && (
              <Button variant="ghost" size="sm" iconOnly aria-label="Recheck backend status" onClick={checkHealth}>
                <RefreshIcon size={14} />
              </Button>
            )}
          </div>
        </div>

        {/* Dismissible error / setup banner */}
        {(errorBanner || (healthChecked && (!health || !health.configured))) && (
          <div
            role="status"
            style={{
              padding: '10px 18px',
              background: errorBanner ? 'var(--danger-soft)' : 'var(--warning-soft)',
              borderBottom: `1px solid ${errorBanner ? 'var(--danger-border)' : 'var(--warning-border)'}`,
              color: errorBanner ? 'var(--danger)' : 'var(--warning)',
              fontSize: 12.5,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <span style={{ lineHeight: 1.4 }}>
              {errorBanner
                ? errorBanner
                : !health
                  ? 'Express backend is not running. Start it with "npm run dev:server" to chat with Groq.'
                  : 'GROQ_API_KEY is missing in server/.env. Add your key there and restart the backend to enable live replies.'}
            </span>
            {errorBanner && (
              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => setErrorBanner(null)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: 'inherit',
                  display: 'flex',
                  padding: 2,
                  flexShrink: 0,
                }}
              >
                <CloseIcon size={14} />
              </button>
            )}
          </div>
        )}

        {/* Messages stream */}
        <div className="chat-messages-scroll">
          {!activeThread || activeThread.messages.length === 0 ? (
            <div
              style={{
                margin: 'auto',
                maxWidth: 520,
                textAlign: 'center',
                padding: '28px 16px',
              }}
            >
              <div
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: 16,
                  background: 'var(--accent-gradient)',
                  color: '#fff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: 'var(--shadow-accent)',
                  marginBottom: 14,
                }}
              >
                <SparklesIcon size={26} />
              </div>
              <h2 style={{ fontSize: 20, fontWeight: 700 }}>What are we mastering today?</h2>
              <p style={{ fontSize: 13.5, color: 'var(--text-muted)', marginTop: 6 }}>
                Ask any concept question, compare theories, or ask follow-ups — powered by Groq.
              </p>
            </div>
          ) : (
            <>
              {activeThread.messages.map((msg, idx) => {
                const isLastAssistant =
                  msg.role === 'assistant' && idx === activeThread.messages.length - 1;
                return (
                  <MessageBubble
                    key={msg.id}
                    message={msg}
                    userInitials={initials}
                    onCopy={handleCopy}
                    onRegenerate={isLastAssistant ? handleRegenerate : undefined}
                  />
                );
              })}

              {isTyping && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 11,
                      background: 'var(--accent-gradient)',
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <SparklesIcon size={16} />
                  </div>
                  <div
                    style={{
                      padding: '12px 16px',
                      borderRadius: '4px 16px 16px 16px',
                      background: 'var(--bg-surface-muted)',
                      border: '1px solid var(--border-subtle)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <div className="typing-dots" aria-label="Waiting for Groq response">
                      <span />
                      <span />
                      <span />
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Thinking with Groq…
                    </span>
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </>
          )}
        </div>

        <details className="chat-documents">
          <summary>Document context · {documentIds.length} selected</summary>
          {documentError && <p role="alert">{documentError}</p>}
          {!documents.length && !documentError && <p>No documents available. Upload materials in Documents.</p>}
          {documents.filter((d) => d.status === 'ready').map((d) => <label key={d.id}>
            <input type="checkbox" checked={documentIds.includes(d.id)}
              disabled={documentIds.length >= 3 && !documentIds.includes(d.id)} onChange={() => toggleDocument(d.id)} /> {d.name}
          </label>)}
          {documentIds.some((id) => !documents.some((d) => d.id === id && d.status === 'ready')) &&
            <Button size="sm" onClick={() => activeThread && onThreadsChange((prev) => prev.map((t) =>
              t.id === activeThread.id ? { ...t, documentIds: [] } : t))}>Clear unavailable selection</Button>}
          <p>Choose up to three documents.</p>
        </details>
        {/* Composer */}
        <ChatComposer
          value={draft}
          onChange={setDraft}
          onSubmit={() => void sendMessage(draft)}
          disabled={isTyping}
          mode={mode}
          onModeChange={setMode}
        />
      </Card>
    </div>
  );
}
