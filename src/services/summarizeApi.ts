import type {
  DifficultConcept,
  FlashcardPair,
  SummaryLength,
  SummaryResult,
} from '../types/study.ts';
import { MAX_UPLOADED_NOTES_CHARS, splitNotes } from './notesChunks.ts';

export const MIN_NOTES_CHARS = 30;
export const MAX_NOTES_CHARS = 24000;

export interface SummarizeApiRequest {
  notes: string;
  length: SummaryLength;
  title?: string;
  subject?: string;
}

export interface SummarizeApiResponse {
  summary: string;
  importantPoints: string[];
  keyDefinitions: { term: string; definition: string }[];
  takeaways: string[];
  difficultConcepts: DifficultConcept[];
  model: string;
  provider: 'groq';
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export class SummarizeApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'SummarizeApiError';
    this.status = status;
    this.code = code;
  }
}

const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') ?? '';

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isDefinitionArray(value: unknown): value is { term: string; definition: string }[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as { term?: unknown }).term === 'string' &&
        typeof (item as { definition?: unknown }).definition === 'string',
    )
  );
}

function isConceptArray(value: unknown): value is DifficultConcept[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as { concept?: unknown }).concept === 'string' &&
        typeof (item as { simpleExplanation?: unknown }).simpleExplanation === 'string',
    )
  );
}

export async function summarizeNotesWithGroq(
  payload: SummarizeApiRequest,
  signal?: AbortSignal,
): Promise<SummarizeApiResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api/summarize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    throw new SummarizeApiError(
      'Cannot reach the Express backend server. Start it with "npm run dev:server".',
      0,
      'NETWORK_ERROR',
    );
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const errObj =
      typeof body === 'object' && body !== null
        ? (body as { error?: unknown; code?: unknown })
        : {};
    const message =
      typeof errObj.error === 'string' && errObj.error.trim()
        ? errObj.error
        : `Summarization failed with status ${response.status}.`;
    const code = typeof errObj.code === 'string' ? errObj.code : 'HTTP_ERROR';
    throw new SummarizeApiError(message, response.status, code);
  }

  const data = body as Partial<SummarizeApiResponse>;
  if (
    typeof data?.summary !== 'string' ||
    !data.summary.trim() ||
    !isStringArray(data.importantPoints) ||
    !isDefinitionArray(data.keyDefinitions) ||
    !isStringArray(data.takeaways) ||
    !isConceptArray(data.difficultConcepts)
  ) {
    throw new SummarizeApiError(
      'Received an unexpected summary structure from the server. Please try again.',
      502,
      'INVALID_RESPONSE',
    );
  }

  return {
    summary: data.summary,
    importantPoints: data.importantPoints,
    keyDefinitions: data.keyDefinitions,
    takeaways: data.takeaways,
    difficultConcepts: data.difficultConcepts,
    model: typeof data.model === 'string' ? data.model : 'groq',
    provider: 'groq',
    usage: data.usage,
  };
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function sectionNotes(summary: SummarizeApiResponse): string {
  return [
    summary.summary, ...summary.importantPoints,
    ...summary.keyDefinitions.map((d) => d.term + ': ' + d.definition),
    ...summary.takeaways,
    ...summary.difficultConcepts.map((c) => c.concept + ': ' + c.simpleExplanation),
  ].join('\n');
}

/** Summarize every section of a long upload, then combine the section summaries. */
export async function summarizeUploadedNotes(
  input: SummarizeApiRequest, signal: AbortSignal, onProgress: (message: string) => void,
): Promise<SummarizeApiResponse> {
  if (input.notes.length > MAX_UPLOADED_NOTES_CHARS) {
    throw new Error('This upload contains more than 120,000 characters of text. Split it into smaller notes files.');
  }
  if (input.notes.length <= MAX_NOTES_CHARS) {
    onProgress('Generating summary…');
    return summarizeNotesWithGroq(input, signal);
  }
  let notes = input.notes;
  for (let round = 0; notes.length > MAX_NOTES_CHARS && round < 4; round++) {
    const chunks = splitNotes(notes, 20_000);
    if (chunks.length > 1 && chunks[chunks.length - 1].length < MIN_NOTES_CHARS) {
      const tail = chunks.pop();
      chunks[chunks.length - 1] += ' ' + tail;
    }
    const sections: string[] = [];
    for (let i = 0; i < chunks.length; i++) {
      onProgress(`Summarizing ${round ? 'combined sections' : 'notes'} ${i + 1} of ${chunks.length}…`);
      const summary = await summarizeNotesWithGroq({ ...input, notes: chunks[i], length: 'short' }, signal);
      sections.push(sectionNotes(summary));
    }
    notes = sections.join('\n\n');
  }
  if (notes.length > MAX_NOTES_CHARS) throw new Error('The sections could not be combined. Please split the file into smaller notes.');
  onProgress('Combining sections…');
  return summarizeNotesWithGroq({ ...input, notes }, signal);
}

export function buildSummaryResultFromApi(
  input: SummarizeApiRequest,
  apiData: SummarizeApiResponse,
): SummaryResult {
  const originalWords = countWords(input.notes);
  const combinedSummaryText = [
    apiData.summary,
    ...apiData.importantPoints,
    ...apiData.takeaways,
  ].join(' ');
  const summaryWords = countWords(combinedSummaryText);
  const savedMinutes = Math.max(1, Math.round((originalWords - Math.min(originalWords, summaryWords)) / 180));

  const flashcards: FlashcardPair[] = [
    ...apiData.keyDefinitions.slice(0, 4).map((item, idx) => ({
      id: `fc-def-${Date.now()}-${idx}`,
      front: `Define: ${item.term}`,
      back: item.definition,
    })),
    ...apiData.difficultConcepts.slice(0, 3).map((item, idx) => ({
      id: `fc-con-${Date.now()}-${idx}`,
      front: `Explain simply: ${item.concept}`,
      back: item.simpleExplanation,
    })),
  ].slice(0, 6);

  const studyQuestions = [
    ...apiData.keyDefinitions.slice(0, 2).map((d) => `How would you define "${d.term}" in your own words?`),
    ...apiData.difficultConcepts
      .slice(0, 2)
      .map((c) => `Explain "${c.concept}" as if teaching a classmate who missed this lecture.`),
  ].slice(0, 4);

  return {
    id: `sum-${Date.now()}`,
    title: input.title?.trim() || 'Untitled Study Notes',
    subject: input.subject?.trim() || 'General',
    sourceText: input.notes.trim(),
    overview: apiData.summary,
    keyPoints: apiData.importantPoints,
    keyTerms: apiData.keyDefinitions,
    takeaways: apiData.takeaways,
    difficultConcepts: apiData.difficultConcepts,
    studyQuestions: studyQuestions.length > 0 ? studyQuestions : ['What is the single most important takeaway from these notes?'],
    flashcards,
    length: input.length,
    style: 'bullets',
    originalWords,
    summaryWords,
    savedMinutes,
    createdAt: 'Just now',
    model: apiData.model,
    provider: 'groq',
  };
}
