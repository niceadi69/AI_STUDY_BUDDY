import { useState } from 'react';
import { summaryToMarkdown } from '../../services/summarizerEngine.ts';
import type { SummaryResult } from '../../types/study.ts';
import { Badge } from '../ui/Badge.tsx';
import { Button } from '../ui/Button.tsx';
import { Card } from '../ui/Card.tsx';
import {
  BrainIcon,
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  LayersIcon,
  SparklesIcon,
} from '../ui/Icons.tsx';

interface SummaryOutputProps {
  summary: SummaryResult | null;
  isLoading: boolean;
  onCopyToast: (msg: string) => void;
  onGenerateQuizFromNote: (title: string, text: string) => void;
  onAskTutorAboutNote: (title: string) => void;
}

type OutputTab = 'summary' | 'terms' | 'flashcards';

export function SummaryOutput({
  summary,
  isLoading,
  onCopyToast,
  onGenerateQuizFromNote,
  onAskTutorAboutNote,
}: SummaryOutputProps) {
  const [tab, setTab] = useState<OutputTab>('summary');
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  const toggleFlip = (id: string) => {
    setFlippedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (isLoading) {
    return (
      <Card style={{ padding: 26, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: 'var(--accent-gradient)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <SparklesIcon size={17} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Analyzing your notes...</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Scoring key sentences, extracting terms, and building flashcards
            </div>
          </div>
        </div>
        <div className="shimmer-bar" style={{ width: '92%' }} />
        <div className="shimmer-bar" style={{ width: '78%' }} />
        <div className="shimmer-bar" style={{ width: '86%' }} />
        <div style={{ height: 8 }} />
        <div className="shimmer-bar" style={{ width: '65%' }} />
        <div className="shimmer-bar" style={{ width: '82%' }} />
      </Card>
    );
  }

  if (!summary) {
    return (
      <Card
        style={{
          padding: '44px 26px',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
        }}
      >
        <div
          style={{
            width: 52,
            height: 52,
            borderRadius: 16,
            background: 'var(--accent-soft)',
            color: 'var(--accent-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <LayersIcon size={24} />
        </div>
        <h3 style={{ fontSize: 17, fontWeight: 700 }}>Your study summary appears here</h3>
        <p style={{ fontSize: 13.5, color: 'var(--text-muted)', maxWidth: 340, lineHeight: 1.55 }}>
          Paste lecture notes, upload a <code>.txt</code> or <code>.md</code> file, or click one of the
          sample lectures on the left to generate key takeaways and flashcards.
        </p>
      </Card>
    );
  }

  const compressionPct = Math.max(
    12,
    Math.min(90, Math.round((1 - summary.summaryWords / Math.max(1, summary.originalWords)) * 100)),
  );

  const handleCopyMarkdown = () => {
    const md = summaryToMarkdown(summary);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(md).catch(() => undefined);
    }
    setCopied(true);
    onCopyToast('Summary copied as Markdown');
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleDownload = () => {
    const md = summaryToMarkdown(summary);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${summary.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'study-summary'}.md`;
    a.click();
    URL.revokeObjectURL(url);
    onCopyToast('Downloaded summary (.md)');
  };

  return (
    <Card style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 18 }} className="animate-scale-in">
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
            <Badge variant="accent">{summary.subject}</Badge>
            <Badge variant="success">−{compressionPct}% shorter</Badge>
            <Badge variant="neutral">~{summary.savedMinutes} min saved</Badge>
          </div>
          <h3 style={{ fontSize: 18, fontWeight: 700 }}>{summary.title}</h3>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
            <span className="tabular-nums">{summary.originalWords}</span> words →{' '}
            <span className="tabular-nums">{summary.summaryWords}</span> words · {summary.length} ·{' '}
            {summary.style}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 7 }}>
          <Button variant="secondary" size="sm" onClick={handleCopyMarkdown}>
            {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
          <Button variant="secondary" size="sm" onClick={handleDownload}>
            <DownloadIcon size={14} />
            Export
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="segmented" style={{ alignSelf: 'flex-start' }} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'summary'}
          className={`segmented-item ${tab === 'summary' ? 'active' : ''}`}
          onClick={() => setTab('summary')}
        >
          Summary
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'terms'}
          className={`segmented-item ${tab === 'terms' ? 'active' : ''}`}
          onClick={() => setTab('terms')}
        >
          Key Terms ({summary.keyTerms.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'flashcards'}
          className={`segmented-item ${tab === 'flashcards' ? 'active' : ''}`}
          onClick={() => setTab('flashcards')}
        >
          Flashcards ({summary.flashcards.length})
        </button>
      </div>

      {/* Tab Body */}
      {tab === 'summary' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div
            style={{
              padding: '14px 16px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--accent-gradient-soft)',
              border: '1px solid var(--accent-border)',
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--accent-text)', marginBottom: 5 }}>
              Executive Overview
            </div>
            <p style={{ fontSize: 13.5, lineHeight: 1.6, color: 'var(--text-primary)' }}>
              {summary.overview}
            </p>
          </div>

          {summary.style === 'cornell' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
                Cornell Cue / Note Pairs
              </div>
              {summary.keyPoints.map((point, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(110px, 0.35fr) minmax(0, 1fr)',
                    gap: 12,
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-surface-muted)',
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-text)' }}>
                    {summary.keyTerms[idx]?.term ?? `Point ${idx + 1}`}
                  </div>
                  <div style={{ fontSize: 13.5, lineHeight: 1.55, color: 'var(--text-primary)' }}>
                    {point}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 9 }}>
                Key Takeaways
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 9 }}>
                {summary.keyPoints.map((point, idx) => (
                  <li key={idx} style={{ fontSize: 13.5, lineHeight: 1.58, color: 'var(--text-primary)' }}>
                    {point}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 9 }}>
              Self-Check Questions
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {summary.studyQuestions.map((q, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '10px 13px',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-surface-muted)',
                    fontSize: 13,
                    color: 'var(--text-secondary)',
                  }}
                >
                  <strong style={{ color: 'var(--text-primary)', marginRight: 6 }}>{idx + 1}.</strong>
                  {q}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'terms' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {summary.keyTerms.map((item) => (
            <div
              key={item.term}
              style={{
                padding: '13px 15px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface-muted)',
              }}
            >
              <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--accent-text)', marginBottom: 4 }}>
                {item.term}
              </div>
              <p style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--text-secondary)' }}>
                {item.definition}
              </p>
            </div>
          ))}
        </div>
      )}

      {tab === 'flashcards' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            Click any card to flip between the active-recall prompt and the answer.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            {summary.flashcards.map((card, idx) => {
              const isFlipped = Boolean(flippedIds[card.id]);
              return (
                <div key={card.id} className="flashcard-scene">
                  <button
                    type="button"
                    className={`flashcard-inner ${isFlipped ? 'flipped' : ''}`}
                    onClick={() => toggleFlip(card.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.06em',
                          color: isFlipped ? 'var(--accent-text)' : 'var(--text-subtle)',
                        }}
                      >
                        {isFlipped ? 'Answer' : `Card ${idx + 1} · Question`}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-subtle)' }}>Tap to flip</span>
                    </div>
                    <div
                      style={{
                        fontSize: 13.5,
                        lineHeight: 1.5,
                        fontWeight: isFlipped ? 500 : 600,
                        color: 'var(--text-primary)',
                      }}
                    >
                      {isFlipped ? card.back : card.front}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Cross-feature actions */}
      <div
        style={{
          display: 'flex',
          gap: 10,
          paddingTop: 14,
          borderTop: '1px solid var(--border-subtle)',
          flexWrap: 'wrap',
        }}
      >
        <Button
          variant="primary"
          size="sm"
          onClick={() => onGenerateQuizFromNote(summary.title, summary.sourceText)}
        >
          <BrainIcon size={15} />
          Quiz Me on These Notes
        </Button>
        <Button
          variant="soft"
          size="sm"
          onClick={() => onAskTutorAboutNote(summary.title)}
        >
          <SparklesIcon size={15} />
          Ask AI Tutor About This
        </Button>
      </div>
    </Card>
  );
}
