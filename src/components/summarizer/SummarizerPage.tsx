import { useEffect, useRef, useState } from 'react';
import { fetchBackendHealth, type BackendHealth } from '../../services/chatApi.ts';
import {
  buildSummaryResultFromApi,
  MAX_NOTES_CHARS,
  MIN_NOTES_CHARS,
  SummarizeApiError,
  summarizeNotesWithGroq,
  summarizeUploadedNotes,
} from '../../services/summarizeApi.ts';
import type { SummaryLength, SummaryResult } from '../../types/study.ts';
import type { CourseLink } from '../../services/courses.ts';
import { Badge } from '../ui/Badge.tsx';
import { Button } from '../ui/Button.tsx';
import { Card, CardHeader } from '../ui/Card.tsx';
import {
  CloseIcon,
  RefreshIcon,
  SparklesIcon,
  TrashIcon,
} from '../ui/Icons.tsx';
import { SummaryOutput } from './SummaryOutput.tsx';
import { NotesUpload, type NotesSelection } from './NotesUpload.tsx';

interface SummarizerPageProps {
  documentNotes?: { title: string; text: string } | null;
  onConsumeDocumentNotes?: () => void;
  savedSummaries: SummaryResult[];
  onRecordSummary: (summary: SummaryResult) => void;
  onDeleteSummary: (id: string) => void;
  onGenerateQuizFromNote: (title: string, text: string, course?: CourseLink, documentId?: string) => void;
  onAskTutorAboutNote: (title: string, course?: CourseLink) => void;
  course: CourseLink | null;
  onToast: (text: string, variant?: 'success' | 'info' | 'warning' | 'error') => void;
}

const LENGTH_OPTIONS: { id: SummaryLength; label: string }[] = [
  { id: 'short', label: 'Short' },
  { id: 'medium', label: 'Medium' },
  { id: 'detailed', label: 'Detailed' },
];

export function SummarizerPage({
  documentNotes,
  onConsumeDocumentNotes,
  savedSummaries,
  onRecordSummary,
  onDeleteSummary,
  onGenerateQuizFromNote,
  onAskTutorAboutNote,
  course,
  onToast,
}: SummarizerPageProps) {
  const [title, setTitle] = useState(documentNotes?.title ?? '');
  const [subject, setSubject] = useState('');
  const [text, setText] = useState(documentNotes?.text ?? '');
  const [sourceMode, setSourceMode] = useState<'manual' | 'upload'>(documentNotes ? 'manual' : 'upload');
  const [selection, setSelection] = useState<NotesSelection | null>(null);
  const [progress, setProgress] = useState('');
  const [length, setLength] = useState<SummaryLength>('medium');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [currentSummary, setCurrentSummary] = useState<SummaryResult | null>(
    savedSummaries[0] ?? null,
  );
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [healthChecked, setHealthChecked] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const markdownInput = useRef<HTMLInputElement>(null);

  const activeText = sourceMode === 'upload' ? selection?.text ?? '' : text;
  const trimmedLength = activeText.trim().length;
  const charCount = activeText.length;
  const wordCount = activeText.trim().split(/\s+/).filter(Boolean).length;
  const isOverLimit = sourceMode === 'manual' && charCount > MAX_NOTES_CHARS;
  const isNearLimit = sourceMode === 'manual' && charCount > MAX_NOTES_CHARS * 0.85 && !isOverLimit;
  const uploading = selection?.status === 'uploading' || selection?.status === 'processing';

  useEffect(() => { if (documentNotes) onConsumeDocumentNotes?.(); }, [documentNotes, onConsumeDocumentNotes]);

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

  const recheckHealth = () => {
    fetchBackendHealth().then((result) => {
      setHealth(result);
      setHealthChecked(true);
    });
  };

  const handleSummarize = async () => {
    setErrorMsg(null);

    if (trimmedLength === 0) {
      const msg = 'Please paste or import your study notes before clicking Summarize.';
      setErrorMsg(msg);
      onToast(msg, 'warning');
      return;
    }
    if (trimmedLength < MIN_NOTES_CHARS) {
      const msg = `Please enter at least ${MIN_NOTES_CHARS} characters so Groq can create a meaningful summary.`;
      setErrorMsg(msg);
      onToast(msg, 'warning');
      return;
    }
    if (isOverLimit) {
      const msg = `Your notes are ${charCount.toLocaleString()} characters long. Please shorten them to ${MAX_NOTES_CHARS.toLocaleString()} characters or fewer.`;
      setErrorMsg(msg);
      onToast(msg, 'warning');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    try {
      const payload = {
        notes: activeText.trim(),
        length,
        title: title.trim() || undefined,
        subject: subject.trim() || undefined,
      };
      const apiData = sourceMode === 'upload'
        ? await summarizeUploadedNotes(payload, controller.signal, setProgress)
        : await summarizeNotesWithGroq(payload, controller.signal);
      const result = { ...buildSummaryResultFromApi(payload, apiData), course: course ?? undefined,
        sourceDocumentId: sourceMode === 'upload' ? selection?.documentId : undefined };

      setCurrentSummary(result);
      onRecordSummary(result);
      setHealth({ ok: true, provider: 'groq', configured: true, model: apiData.model });
      setHealthChecked(true);
      onToast('Summary generated with Groq!', 'success');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }
      const message =
        error instanceof SummarizeApiError
          ? error.message
          : error instanceof Error ? error.message : 'Could not generate a summary right now. Please try again.';
      setErrorMsg(message);
      onToast(message, 'error');
    } finally {
      setIsLoading(false);
      setProgress('');
    }
  };

  const handleClear = () => {
    abortRef.current?.abort();
    setTitle('');
    setSubject('');
    setText('');
    setSelection(null);
    setErrorMsg(null);
    onToast('Notes cleared', 'info');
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div className="grid-split">
        {/* Left input panel */}
        <Card
          style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}
          className="animate-slide-up"
        >
          <CardHeader
            title="Study Notes Input"
            subtitle="Upload lecture notes or paste your own text"
            action={
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                {statusBadge}
                {healthChecked && (!health || !health.configured) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    iconOnly
                    aria-label="Recheck backend status"
                    onClick={recheckHealth}
                  >
                    <RefreshIcon size={14} />
                  </Button>
                )}
              </div>
            }
          />

          <div className="segmented notes-source-toggle" role="group" aria-label="Notes source">
            <button type="button" disabled={isLoading || uploading} className={`segmented-item ${sourceMode === 'upload' ? 'active' : ''}`}
              onClick={() => { setSourceMode('upload'); setErrorMsg(null); }}>Upload file</button>
            <button type="button" disabled={isLoading || uploading} className={`segmented-item ${sourceMode === 'manual' ? 'active' : ''}`}
              onClick={() => { setSourceMode('manual'); setErrorMsg(null); }}>Paste notes</button>
          </div>
          {sourceMode === 'upload' && <NotesUpload selection={selection} course={course} disabled={isLoading}
            onChange={(next) => {
              setSelection(next); setErrorMsg(null);
              if (next?.status === 'ready' && !title.trim()) setTitle(next.name.replace(/\.(pdf|docx|txt)$/i, '').slice(0, 120));
            }} />}

          <div className="notes-metadata">
            <div>
              <label className="field-label" htmlFor="note-title">
                Note Title <span style={{ color: 'var(--text-subtle)', fontWeight: 400 }}>(optional)</span>
              </label>
              <input
                id="note-title"
                className="input"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Notes title"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="note-subject">
                Subject
              </label>
              <input
                id="note-subject"
                className="input"
                maxLength={80}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject"
              />
            </div>
          </div>

          {sourceMode === 'manual' && <div>
            <input ref={markdownInput} type="file" accept=".md,text/markdown" hidden onChange={(e) => {
              const file = e.target.files?.[0]; e.target.value = '';
              if (!file) return;
              if (!/\.md$/i.test(file.name) || file.size > 200_000) {
                setErrorMsg('Choose a Markdown file smaller than 200 KB.'); return;
              }
              void file.text().then((content) => {
                if (!content.trim()) { setErrorMsg('The selected file appears empty.'); return; }
                setText(content); setTitle(file.name.replace(/\.md$/i, '').slice(0, 120)); setErrorMsg(null);
              }).catch(() => setErrorMsg('Could not read the Markdown file.'));
            }} />
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: 6,
                flexWrap: 'wrap',
              }}
            >
              <label className="field-label" htmlFor="note-content" style={{ marginBottom: 0 }}>
                Lecture / Study Notes
              </label>
              <span
                className="tabular-nums"
                style={{
                  fontSize: 11.5,
                  fontWeight: isOverLimit || isNearLimit ? 700 : 500,
                  color: isOverLimit
                    ? 'var(--danger)'
                    : isNearLimit
                      ? 'var(--warning)'
                      : 'var(--text-subtle)',
                }}
              >
                {charCount.toLocaleString()} / {MAX_NOTES_CHARS.toLocaleString()} chars · {wordCount}{' '}
                words
              </span>
            </div>
            <textarea
              id="note-content"
              className="textarea"
              rows={12}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Paste your raw lecture notes, textbook excerpt, or study guide here..."
              style={{
                borderColor: isOverLimit ? 'var(--danger)' : undefined,
              }}
            />
            <div style={{ fontSize: 11.5, color: 'var(--text-subtle)', marginTop: 6 }}>
              Pasted notes are treated strictly as untrusted study text and summarized into structured
              JSON via Groq.
            </div>
            <Button variant="ghost" size="sm" onClick={() => markdownInput.current?.click()}>Import Markdown</Button>
          </div>}

          {/* Inline validation / API error message */}
          {errorMsg && (
            <div
              role="alert"
              style={{
                padding: '10px 13px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--danger-soft)',
                border: '1px solid var(--danger-border)',
                color: 'var(--danger)',
                fontSize: 12.5,
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <span style={{ lineHeight: 1.45 }}>{errorMsg}</span>
              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => setErrorMsg(null)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: 'inherit',
                  padding: 2,
                  display: 'flex',
                  flexShrink: 0,
                }}
              >
                <CloseIcon size={14} />
              </button>
            </div>
          )}

          {/* Setup warning when backend offline or key missing */}
          {!errorMsg && healthChecked && (!health || !health.configured) && (
            <div
              role="status"
              style={{
                padding: '10px 13px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--warning-soft)',
                border: '1px solid var(--warning-border)',
                color: 'var(--warning)',
                fontSize: 12.5,
                lineHeight: 1.45,
              }}
            >
              {!health
                ? 'Express backend is not running. Start it with "npm run dev:server" to summarize notes with Groq.'
                : 'GROQ_API_KEY is not configured in server/.env yet. Add your key and restart the backend.'}
            </div>
          )}

          {/* Summary length selector */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div>
              <div className="field-label">Summary Length</div>
              <div className="segmented" role="group" aria-label="Summary length">
                {LENGTH_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`segmented-item ${length === opt.id ? 'active' : ''}`}
                    onClick={() => setLength(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {length === 'short'
                ? 'Fast revision bullets'
                : length === 'medium'
                  ? 'Balanced exam coverage'
                  : 'Deep concepts & definitions'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Button
              variant="primary"
              size="lg"
              style={{ flex: '1 1 200px' }}
              disabled={isLoading || isOverLimit || (sourceMode === 'upload' && selection?.status !== 'ready')}
              onClick={() => void handleSummarize()}
            >
              <SparklesIcon size={17} />
              {isLoading
                ? progress || 'Summarizing with Groq…'
                : currentSummary && currentSummary.sourceText === activeText.trim()
                  ? 'Summarize Again'
                  : 'Summarize Notes'}
            </Button>
            <Button
              variant="ghost"
              size="lg"
              disabled={isLoading || uploading || (!text && !title && !errorMsg && !selection)}
              onClick={handleClear}
            >
              Clear
            </Button>
          </div>
        </Card>

        {/* Right results panel */}
        <SummaryOutput
          summary={currentSummary}
          isLoading={isLoading}
          canResummarize={!isLoading && trimmedLength >= MIN_NOTES_CHARS && !isOverLimit}
          onResummarize={() => void handleSummarize()}
          onCopyToast={(msg) => onToast(msg, 'success')}
          onGenerateQuizFromNote={(title, text, documentId) =>
            onGenerateQuizFromNote(title, text, currentSummary?.course, documentId)}
          onAskTutorAboutNote={(title) => onAskTutorAboutNote(title, currentSummary?.course)}
        />
      </div>

      {/* Saved summaries library */}
      <Card style={{ padding: 22 }} className="animate-slide-up stagger-2">
        <CardHeader
          title="Saved Summary Library"
          subtitle="Click any past summary to reopen, copy sections, or review flashcards"
          action={<Badge variant="neutral">{savedSummaries.length} saved</Badge>}
        />
        {savedSummaries.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            Summaries you generate will be saved automatically in your browser.
          </p>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
              gap: 12,
            }}
          >
            {savedSummaries.map((item) => {
              const isSelected = currentSummary?.id === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => setCurrentSummary(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setCurrentSummary(item);
                    }
                  }}
                  style={{
                    padding: 15,
                    borderRadius: 'var(--radius-md)',
                    border: `1px solid ${isSelected ? 'var(--accent-border)' : 'var(--border-subtle)'}`,
                    background: isSelected ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    transition: 'all var(--transition-fast)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Badge variant={isSelected ? 'accent' : 'neutral'}>{item.subject}</Badge>
                      {item.provider === 'groq' && <Badge variant="success">Groq</Badge>}
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete summary ${item.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSummary(item.id);
                        if (currentSummary?.id === item.id) {
                          setCurrentSummary(savedSummaries.find((s) => s.id !== item.id) ?? null);
                        }
                        onToast('Summary removed', 'info');
                      }}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--text-subtle)',
                        padding: 2,
                        display: 'flex',
                      }}
                    >
                      <TrashIcon size={14} />
                    </button>
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                    {item.title}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: 'var(--text-muted)',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {item.overview}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-subtle)', marginTop: 'auto' }}>
                    {item.keyTerms.length} defs · {item.flashcards.length} cards · {item.createdAt}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
