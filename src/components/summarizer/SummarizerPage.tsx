import { useRef, useState, type ChangeEvent } from 'react';
import { SAMPLE_NOTES } from '../../data/sampleData.ts';
import { summarizeNotesLocally } from '../../services/summarizerEngine.ts';
import type { SummaryLength, SummaryResult, SummaryStyle } from '../../types/study.ts';
import { Badge } from '../ui/Badge.tsx';
import { Button } from '../ui/Button.tsx';
import { Card, CardHeader } from '../ui/Card.tsx';
import { BookOpenIcon, SparklesIcon, TrashIcon, UploadIcon } from '../ui/Icons.tsx';
import { SummaryOutput } from './SummaryOutput.tsx';

interface SummarizerPageProps {
  savedSummaries: SummaryResult[];
  onRecordSummary: (summary: SummaryResult) => void;
  onDeleteSummary: (id: string) => void;
  onGenerateQuizFromNote: (title: string, text: string) => void;
  onAskTutorAboutNote: (title: string) => void;
  onToast: (text: string, variant?: 'success' | 'info' | 'warning' | 'error') => void;
}

export function SummarizerPage({
  savedSummaries,
  onRecordSummary,
  onDeleteSummary,
  onGenerateQuizFromNote,
  onAskTutorAboutNote,
  onToast,
}: SummarizerPageProps) {
  const [title, setTitle] = useState(SAMPLE_NOTES[0].title);
  const [subject, setSubject] = useState(SAMPLE_NOTES[0].subject);
  const [text, setText] = useState(SAMPLE_NOTES[0].content);
  const [length, setLength] = useState<SummaryLength>('balanced');
  const [style, setStyle] = useState<SummaryStyle>('bullets');
  const [isLoading, setIsLoading] = useState(false);
  const [currentSummary, setCurrentSummary] = useState<SummaryResult | null>(savedSummaries[0] ?? null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const wordCount = text.trim().split(/\s+/).filter(Boolean).length;

  const handleLoadSample = (sampleId: string) => {
    const note = SAMPLE_NOTES.find((n) => n.id === sampleId);
    if (!note) return;
    setTitle(note.title);
    setSubject(note.subject);
    setText(note.content);
    onToast(`Loaded sample: ${note.title}`, 'info');
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (!content.trim()) {
        onToast('The selected file appears empty', 'warning');
        return;
      }
      setTitle(file.name.replace(/\.(txt|md)$/i, ''));
      setText(content);
      onToast(`Imported ${file.name}`, 'success');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSummarize = () => {
    if (wordCount < 15) {
      onToast('Paste at least 15 words of notes to summarize', 'warning');
      return;
    }
    setIsLoading(true);
    window.setTimeout(() => {
      const result = summarizeNotesLocally({ title, subject, text, length, style });
      setCurrentSummary(result);
      onRecordSummary(result);
      setIsLoading(false);
      onToast('Summary & flashcards ready!', 'success');
    }, 620);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div className="grid-split">
        {/* Left input editor */}
        <Card style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }} className="animate-slide-up">
          <CardHeader
            title="Source Lecture Notes"
            subtitle="Paste text, load a sample lecture, or import a .txt / .md file"
            action={
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.md,text/plain,text/markdown"
                  className="sr-only"
                  onChange={handleFileUpload}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <UploadIcon size={14} />
                  Import
                </Button>
              </>
            }
          />

          {/* Quick sample loaders */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
            {SAMPLE_NOTES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => handleLoadSample(sample.id)}
                className="btn btn-sm btn-soft"
              >
                <BookOpenIcon size={13} />
                {sample.tag}
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 126px', gap: 10 }}>
            <div>
              <label className="field-label" htmlFor="note-title">
                Note Title
              </label>
              <input
                id="note-title"
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Week 7 Neural Networks"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="note-subject">
                Subject
              </label>
              <input
                id="note-subject"
                className="input"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="CS 320"
              />
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <label className="field-label" htmlFor="note-content" style={{ marginBottom: 0 }}>
                Notes Content
              </label>
              <span className="tabular-nums" style={{ fontSize: 11.5, color: 'var(--text-subtle)' }}>
                {wordCount} words · ~{Math.max(1, Math.ceil(wordCount / 200))} min read
              </span>
            </div>
            <textarea
              id="note-content"
              className="textarea"
              rows={11}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste your raw lecture notes, textbook excerpt, or article here..."
            />
          </div>

          {/* Controls */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: 14,
              flexWrap: 'wrap',
            }}
          >
            <div>
              <div className="field-label">Summary Length</div>
              <div className="segmented" role="group" aria-label="Summary length">
                {(['concise', 'balanced', 'detailed'] as SummaryLength[]).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className={`segmented-item ${length === opt ? 'active' : ''}`}
                    style={{ textTransform: 'capitalize' }}
                    onClick={() => setLength(opt)}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="field-label">Output Format</div>
              <div className="segmented" role="group" aria-label="Summary style">
                {(
                  [
                    { id: 'bullets', label: 'Bullets' },
                    { id: 'cornell', label: 'Cornell' },
                    { id: 'flashcards', label: 'Cards' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`segmented-item ${style === opt.id ? 'active' : ''}`}
                    onClick={() => setStyle(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <Button
              variant="primary"
              size="lg"
              style={{ flex: 1 }}
              disabled={isLoading || wordCount < 10}
              onClick={handleSummarize}
            >
              <SparklesIcon size={17} />
              {isLoading ? 'Summarizing...' : 'Generate Smart Summary'}
            </Button>
            <Button
              variant="ghost"
              size="lg"
              disabled={!text}
              onClick={() => {
                setTitle('');
                setText('');
              }}
            >
              Clear
            </Button>
          </div>
        </Card>

        {/* Right output workspace */}
        <SummaryOutput
          summary={currentSummary}
          isLoading={isLoading}
          onCopyToast={(msg) => onToast(msg, 'success')}
          onGenerateQuizFromNote={onGenerateQuizFromNote}
          onAskTutorAboutNote={onAskTutorAboutNote}
        />
      </div>

      {/* Saved summaries library */}
      <Card style={{ padding: 22 }} className="animate-slide-up stagger-2">
        <CardHeader
          title="Saved Summary Library"
          subtitle="Click any past summary to reopen, export, or practice flashcards"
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
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Badge variant={isSelected ? 'accent' : 'neutral'}>{item.subject}</Badge>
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
                    {item.flashcards.length} flashcards · {item.createdAt}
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
