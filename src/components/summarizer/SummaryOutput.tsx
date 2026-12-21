import { useState, type ReactNode } from 'react';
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
  RefreshIcon,
  SparklesIcon,
} from '../ui/Icons.tsx';

interface SummaryOutputProps {
  summary: SummaryResult | null;
  isLoading: boolean;
  canResummarize: boolean;
  onResummarize: () => void;
  onCopyToast: (msg: string) => void;
  onGenerateQuizFromNote: (title: string, text: string, documentId?: string) => void;
  onAskTutorAboutNote: (title: string) => void;
}

type OutputTab = 'overview' | 'flashcards';

interface SectionHeaderProps {
  title: string;
  sectionKey: string;
  copiedKey: string | null;
  onCopySection: (key: string, label: string, text: string) => void;
  copyText: string;
  accent?: string;
}

function SectionHeader({
  title,
  sectionKey,
  copiedKey,
  onCopySection,
  copyText,
  accent,
}: SectionHeaderProps) {
  const isCopied = copiedKey === sectionKey;
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        marginBottom: 8,
      }}
    >
      <div
        style={{
          fontSize: 11.5,
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
          color: accent ?? 'var(--text-secondary)',
        }}
      >
        {title}
      </div>
      <button
        type="button"
        onClick={() => onCopySection(sectionKey, title, copyText)}
        style={{
          border: 'none',
          background: 'transparent',
          color: isCopied ? 'var(--success)' : 'var(--text-muted)',
          fontSize: 11.5,
          fontWeight: 600,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          padding: '3px 7px',
          borderRadius: 6,
          transition: 'all var(--transition-fast)',
        }}
        aria-label={`Copy ${title}`}
      >
        {isCopied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
        {isCopied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

function SectionCard({ children, tinted = false }: { children: ReactNode; tinted?: boolean }) {
  return (
    <div
      style={{
        padding: '15px 16px',
        borderRadius: 'var(--radius-md)',
        background: tinted ? 'var(--accent-gradient-soft)' : 'var(--bg-surface-muted)',
        border: `1px solid ${tinted ? 'var(--accent-border)' : 'var(--border-subtle)'}`,
      }}
    >
      {children}
    </div>
  );
}

export function SummaryOutput({
  summary,
  isLoading,
  canResummarize,
  onResummarize,
  onCopyToast,
  onGenerateQuizFromNote,
  onAskTutorAboutNote,
}: SummaryOutputProps) {
  const [tab, setTab] = useState<OutputTab>('overview');
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const toggleFlip = (id: string) => {
    setFlippedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const copyText = (key: string, label: string, content: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(content).catch(() => undefined);
    }
    setCopiedKey(key);
    onCopyToast(`${label} copied to clipboard`);
    window.setTimeout(() => {
      setCopiedKey((current) => (current === key ? null : current));
    }, 1600);
  };

  if (isLoading) {
    return (
      <Card style={{ padding: 26, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
              boxShadow: 'var(--shadow-accent)',
            }}
          >
            <SparklesIcon size={17} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Summarizing with Groq…</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Extracting key points, definitions, takeaways, and simple explanations
            </div>
          </div>
        </div>
        <div className="shimmer-bar" style={{ width: '94%' }} />
        <div className="shimmer-bar" style={{ width: '80%' }} />
        <div style={{ height: 6 }} />
        <div className="shimmer-bar" style={{ width: '88%' }} />
        <div className="shimmer-bar" style={{ width: '72%' }} />
        <div className="shimmer-bar" style={{ width: '85%' }} />
        <div style={{ height: 6 }} />
        <div className="shimmer-bar" style={{ width: '64%' }} />
        <div className="shimmer-bar" style={{ width: '78%' }} />
      </Card>
    );
  }

  if (!summary) {
    return (
      <Card
        style={{
          padding: '48px 26px',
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
            width: 54,
            height: 54,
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
        <h3 style={{ fontSize: 17.5, fontWeight: 700 }}>Structured AI summary appears here</h3>
        <p style={{ fontSize: 13.5, color: 'var(--text-muted)', maxWidth: 360, lineHeight: 1.55 }}>
          Paste lecture notes or upload a <code>.txt</code> / <code>.md</code> file, choose Short,
          Medium, or Detailed, and click <strong>Summarize Notes</strong> to generate structured
          study notes with Groq.
        </p>
      </Card>
    );
  }

  const compressionPct = Math.max(
    0,
    Math.min(92, Math.round((1 - summary.summaryWords / Math.max(1, summary.originalWords)) * 100)),
  );
  const takeaways = summary.takeaways ?? [];
  const difficultConcepts = summary.difficultConcepts ?? [];
  const displayLength =
    summary.length === 'concise'
      ? 'short'
      : summary.length === 'balanced'
        ? 'medium'
        : summary.length;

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
        <div style={{ minWidth: 0, flex: '1 1 220px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', marginBottom: 7 }}>
            <Badge variant="accent">{summary.subject}</Badge>
            <Badge variant={summary.provider === 'groq' ? 'success' : 'neutral'}>
              {summary.provider === 'groq' ? 'Groq AI' : 'Saved summary'}
            </Badge>
            {compressionPct >= 10 && <Badge variant="info">−{compressionPct}% shorter</Badge>}
          </div>
          <h3 style={{ fontSize: 18.5, fontWeight: 700, lineHeight: 1.3 }}>{summary.title}</h3>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            <span className="tabular-nums">{summary.originalWords}</span> words →{' '}
            <span className="tabular-nums">{summary.summaryWords}</span> words ·{' '}
            <span style={{ textTransform: 'capitalize' }}>{displayLength}</span>
            {summary.model ? ` · ${summary.model}` : ''}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => copyText('full', 'Full summary', summaryToMarkdown(summary))}
          >
            {copiedKey === 'full' ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
            {copiedKey === 'full' ? 'Copied' : 'Copy All'}
          </Button>
          <Button variant="secondary" size="sm" onClick={handleDownload}>
            <DownloadIcon size={14} />
            Export
          </Button>
          <Button variant="soft" size="sm" disabled={!canResummarize} onClick={onResummarize}>
            <RefreshIcon size={14} />
            Again
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="segmented" style={{ alignSelf: 'flex-start' }} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'overview'}
          className={`segmented-item ${tab === 'overview' ? 'active' : ''}`}
          onClick={() => setTab('overview')}
        >
          Study Guide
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

      {/* Tab Body — all AI text rendered safely as plain React text nodes (no raw HTML) */}
      {tab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* 1. Concise Summary */}
          <SectionCard tinted>
            <SectionHeader
              title="Concise Summary"
              sectionKey="summary"
              copiedKey={copiedKey}
              onCopySection={copyText}
              copyText={summary.overview}
              accent="var(--accent-text)"
            />
            <p style={{ fontSize: 13.75, lineHeight: 1.62, color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>
              {summary.overview}
            </p>
          </SectionCard>

          {/* 2. Important Points */}
          <SectionCard>
            <SectionHeader
              title={`Important Points (${summary.keyPoints.length})`}
              sectionKey="points"
              copiedKey={copiedKey}
              onCopySection={copyText}
              copyText={summary.keyPoints.map((p) => `- ${p}`).join('\n')}
            />
            <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {summary.keyPoints.map((point, idx) => (
                <li key={idx} style={{ fontSize: 13.5, lineHeight: 1.56, color: 'var(--text-primary)' }}>
                  {point}
                </li>
              ))}
            </ul>
          </SectionCard>

          {/* 3. Key Definitions */}
          {summary.keyTerms.length > 0 && (
            <SectionCard>
              <SectionHeader
                title={`Key Definitions (${summary.keyTerms.length})`}
                sectionKey="definitions"
                copiedKey={copiedKey}
                onCopySection={copyText}
                copyText={summary.keyTerms.map((t) => `${t.term}: ${t.definition}`).join('\n')}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {summary.keyTerms.map((item, idx) => (
                  <div
                    key={`${item.term}-${idx}`}
                    style={{
                      padding: '10px 13px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-text)' }}>
                      {item.term}
                    </div>
                    <p style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {item.definition}
                    </p>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}

          {/* 4. Important Takeaways */}
          {takeaways.length > 0 && (
            <SectionCard>
              <SectionHeader
                title={`Important Takeaways (${takeaways.length})`}
                sectionKey="takeaways"
                copiedKey={copiedKey}
                onCopySection={copyText}
                copyText={takeaways.map((t, i) => `${i + 1}. ${t}`).join('\n')}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {takeaways.map((item, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 9,
                      fontSize: 13.5,
                      lineHeight: 1.55,
                      color: 'var(--text-primary)',
                    }}
                  >
                    <span
                      className="tabular-nums"
                      style={{
                        width: 21,
                        height: 21,
                        borderRadius: 6,
                        background: 'var(--success-soft)',
                        color: 'var(--success)',
                        fontSize: 11.5,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginTop: 2,
                      }}
                    >
                      {idx + 1}
                    </span>
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}

          {/* 5. Difficult Concepts Explained Simply */}
          {difficultConcepts.length > 0 && (
            <SectionCard>
              <SectionHeader
                title={`Difficult Concepts Explained Simply (${difficultConcepts.length})`}
                sectionKey="concepts"
                copiedKey={copiedKey}
                onCopySection={copyText}
                copyText={difficultConcepts
                  .map((c) => `${c.concept}: ${c.simpleExplanation}`)
                  .join('\n\n')}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {difficultConcepts.map((item, idx) => (
                  <div
                    key={`${item.concept}-${idx}`}
                    style={{
                      padding: '11px 14px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-surface)',
                      borderLeft: '3px solid var(--accent-primary)',
                      borderTop: '1px solid var(--border-subtle)',
                      borderRight: '1px solid var(--border-subtle)',
                      borderBottom: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div style={{ fontSize: 13.25, fontWeight: 700, color: 'var(--text-primary)' }}>
                      {item.concept}
                    </div>
                    <p style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--text-secondary)', marginTop: 3 }}>
                      {item.simpleExplanation}
                    </p>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}
        </div>
      )}

      {tab === 'flashcards' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {summary.flashcards.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              No flashcards were generated for this summary. Try summarizing longer notes or using
              the Detailed length.
            </p>
          ) : (
            <>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Click any card to flip between the active-recall prompt and the explanation.
              </p>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 12,
                }}
              >
                {summary.flashcards.map((card, idx) => {
                  const isFlipped = Boolean(flippedIds[card.id]);
                  return (
                    <div key={card.id} className="flashcard-scene">
                      <button
                        type="button"
                        className={`flashcard-inner ${isFlipped ? 'flipped' : ''}`}
                        onClick={() => toggleFlip(card.id)}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            width: '100%',
                          }}
                        >
                          <span
                            style={{
                              fontSize: 10.5,
                              fontWeight: 700,
                              textTransform: 'uppercase',
                              letterSpacing: '0.06em',
                              color: isFlipped ? 'var(--accent-text)' : 'var(--text-subtle)',
                            }}
                          >
                            {isFlipped ? 'Answer' : `Card ${idx + 1} · Prompt`}
                          </span>
                          <span style={{ fontSize: 11, color: 'var(--text-subtle)' }}>Tap</span>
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
            </>
          )}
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
          onClick={() => onGenerateQuizFromNote(summary.title, summary.sourceText, summary.sourceDocumentId)}
        >
          <BrainIcon size={15} />
          Quiz Me on These Notes
        </Button>
        <Button variant="soft" size="sm" onClick={() => onAskTutorAboutNote(summary.title)}>
          <SparklesIcon size={15} />
          Ask AI Tutor About This
        </Button>
      </div>
    </Card>
  );
}
