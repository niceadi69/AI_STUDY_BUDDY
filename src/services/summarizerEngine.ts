import type {
  FlashcardPair,
  SummaryLength,
  SummaryResult,
  SummaryStyle,
} from '../types/study.ts';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'are', 'from', 'into', 'also', 'such',
  'have', 'has', 'had', 'were', 'was', 'will', 'would', 'could', 'should', 'their',
  'there', 'these', 'those', 'they', 'them', 'than', 'then', 'when', 'where', 'which',
  'while', 'about', 'after', 'before', 'between', 'through', 'during', 'under', 'over',
  'more', 'most', 'less', 'least', 'many', 'much', 'very', 'often', 'only', 'just',
  'each', 'both', 'because', 'however', 'therefore', 'thus', 'does', 'doing', 'done',
  'being', 'been', 'some', 'other', 'used', 'using', 'uses', 'make', 'makes', 'made',
  'well', 'can', 'may', 'might', 'must', 'not', 'but', 'all', 'any', 'one', 'two',
  'per', 'its', 'our', 'your', 'you', 'she', 'him', 'his', 'her', 'who', 'whom',
]);

function splitSentences(text: string): string[] {
  return text
    .replace(/\r?\n+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 24);
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function scoreSentences(sentences: string[], frequencies: Map<string, number>): number[] {
  return sentences.map((sentence, idx) => {
    const words = tokenize(sentence);
    if (words.length === 0) return 0;
    const freqSum = words.reduce((acc, word) => acc + (frequencies.get(word) ?? 0), 0);
    const avgScore = freqSum / Math.sqrt(words.length);
    const positionBoost = idx === 0 ? 1.28 : idx < 3 ? 1.1 : 1;
    const signalBoost = /(important|critical|central|primary|therefore|key|consists|occurs|causes|known as|defined as|prevents|produces|requires)/i.test(sentence)
      ? 1.18
      : 1;
    return avgScore * positionBoost * signalBoost;
  });
}

function extractKeyTerms(
  sentences: string[],
  frequencies: Map<string, number>,
  limit: number,
): { term: string; definition: string }[] {
  const ranked = Array.from(frequencies.entries())
    .filter(([word, count]) => count >= 2 || word.length >= 7)
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length);

  const terms: { term: string; definition: string }[] = [];
  const usedSentences = new Set<number>();

  for (const [word] of ranked) {
    if (terms.length >= limit) break;
    const matchIndex = sentences.findIndex(
      (s, idx) => !usedSentences.has(idx) && s.toLowerCase().includes(word),
    );
    if (matchIndex !== -1) {
      usedSentences.add(matchIndex);
      terms.push({
        term: capitalize(word),
        definition: sentences[matchIndex],
      });
    }
  }

  return terms;
}

function buildFlashcards(
  keyTerms: { term: string; definition: string }[],
  keyPoints: string[],
): FlashcardPair[] {
  const cards: FlashcardPair[] = keyTerms.slice(0, 4).map((item, idx) => ({
    id: `fc-${Date.now()}-${idx}`,
    front: `How do these notes describe "${item.term}"?`,
    back: item.definition,
  }));

  if (cards.length < 4) {
    keyPoints.slice(0, 4 - cards.length).forEach((point, idx) => {
      const words = point.split(' ');
      const lead = words.slice(0, Math.min(5, words.length)).join(' ');
      cards.push({
        id: `fc-extra-${Date.now()}-${idx}`,
        front: `Complete the key takeaway starting with: "${lead}..."`,
        back: point,
      });
    });
  }

  return cards;
}

export interface SummarizeOptions {
  title: string;
  subject: string;
  text: string;
  length: SummaryLength;
  style: SummaryStyle;
}

export function summarizeNotesLocally(options: SummarizeOptions): SummaryResult {
  const { title, subject, text, length, style } = options;
  const cleanedText = text.trim();
  const originalWords = countWords(cleanedText);
  const sentences = splitSentences(cleanedText);

  const targetCount = length === 'short' ? 3 : length === 'medium' ? 5 : 7;
  const fallbackSentences = sentences.length > 0 ? sentences : [cleanedText];

  // Build frequency table
  const frequencies = new Map<string, number>();
  for (const word of tokenize(cleanedText)) {
    frequencies.set(word, (frequencies.get(word) ?? 0) + 1);
  }

  const scores = scoreSentences(fallbackSentences, frequencies);
  const pickedIndices = fallbackSentences
    .map((_, idx) => idx)
    .sort((a, b) => scores[b] - scores[a])
    .slice(0, Math.min(targetCount, fallbackSentences.length))
    .sort((a, b) => a - b);

  const keyPoints = pickedIndices.map((idx) => fallbackSentences[idx]);
  const overview = keyPoints.slice(0, 2).join(' ');
  const keyTerms = extractKeyTerms(fallbackSentences, frequencies, length === 'short' ? 3 : 5);

  const studyQuestions = [
    ...keyTerms.slice(0, 3).map((t) => `In your own words, what role does "${t.term}" play here?`),
    'Which single concept from these notes is most likely to appear as an exam short-answer question?',
  ].slice(0, 4);

  const flashcards = buildFlashcards(keyTerms, keyPoints);

  const summaryWords = Math.min(originalWords, Math.max(18, countWords(keyPoints.join(' '))));
  const savedMinutes = Math.max(1, Math.round(((originalWords - summaryWords) / 180) * 10) / 10);

  return {
    id: `sum-${Date.now()}`,
    title: title.trim() || 'Untitled Study Note',
    subject: subject.trim() || 'General',
    sourceText: cleanedText,
    overview,
    keyPoints,
    keyTerms,
    studyQuestions,
    flashcards,
    length,
    style,
    originalWords,
    summaryWords,
    savedMinutes: Math.max(1, Math.round(savedMinutes)),
    createdAt: 'Just now',
  };
}

export function summaryToMarkdown(summary: SummaryResult): string {
  const sections: string[] = [
    `# ${summary.title}`,
    `**Subject:** ${summary.subject} · **Length:** ${summary.length}${summary.model ? ` · **Model:** ${summary.model}` : ''}`,
    '',
    '## Concise Summary',
    summary.overview,
    '',
    '## Important Points',
    ...summary.keyPoints.map((p) => `- ${p}`),
  ];

  if (summary.keyTerms.length > 0) {
    sections.push(
      '',
      '## Key Definitions',
      ...summary.keyTerms.map((t) => `- **${t.term}:** ${t.definition}`),
    );
  }

  if (summary.takeaways && summary.takeaways.length > 0) {
    sections.push(
      '',
      '## Important Takeaways',
      ...summary.takeaways.map((t) => `- ${t}`),
    );
  }

  if (summary.difficultConcepts && summary.difficultConcepts.length > 0) {
    sections.push(
      '',
      '## Difficult Concepts Explained Simply',
      ...summary.difficultConcepts.map((c) => `- **${c.concept}:** ${c.simpleExplanation}`),
    );
  }

  return sections.join('\n');
}
