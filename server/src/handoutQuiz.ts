import { z } from 'zod';

// Keep mathematical symbols and numbers distinct while ignoring typography in quotes.
function layoutText(text: string): string {
  return text.normalize('NFC')
    .replace(/[\u200B\u200C\u200D\uFEFF]/g, '')
    .replace(/(\p{L})[-\u2010\u00AD][ \t]*(?:\r?\n[ \t]*){1,3}(?=\p{Ll})/gu, '$1')
    .replace(/\u00AD/g, '')
    .replace(/\r\n?/g, '\n');
}

interface SourceToken { value: string; start: number; end: number }
function sourceTokens(text: string): SourceToken[] {
  const tokens: SourceToken[] = [];
  // Ignore punctuation and list markers, retaining operators and decimal numbers.
  const pattern = /\p{N}+(?:[.,]\p{N}+)+|[\p{L}\p{N}\p{M}]+|[=+<>≤≥±×÷/%^−]|-(?=\p{N})|(?<!\S)-(?!\S)/gu;
  for (const match of text.matchAll(pattern)) {
    // A dash at the beginning of a line can be a list marker in extracted text.
    if (match[0] === '-' && /^[ \t]*$/u.test(text.slice(text.lastIndexOf('\n', match.index - 1) + 1, match.index)) &&
      /^[ \t]+\p{L}/u.test(text.slice(match.index + 1))) continue;
    const value = match[0].normalize('NFC')
      .replace(/[ﬀﬁﬂﬃﬄﬅﬆ]/g, (c) => ({ 'ﬀ': 'ff', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬃ': 'ffi', 'ﬄ': 'ffl', 'ﬅ': 'st', 'ﬆ': 'st' })[c] ?? c)
      .replace(/−/g, '-').toLocaleLowerCase('en');
    tokens.push({ value, start: match.index, end: match.index + match[0].length });
  }
  return tokens;
}
function tokenValues(text: string): string[] { return sourceTokens(layoutText(text)).map((t) => t.value); }
function sameTokens(a: string, b: string): boolean {
  const left = tokenValues(a), right = tokenValues(b);
  return left.length > 0 && left.length === right.length && left.every((t, i) => t === right[i]);
}

export const HandoutType = z.enum(['mcq', 'tf', 'short']);
export const HandoutDifficulty = z.enum(['easy', 'medium', 'hard']);
export const HandoutSettings = z.object({
  documentId: z.string().uuid(),
  questionCount: z.number().int().min(1).max(15),
  difficulty: z.enum(['easy', 'medium', 'hard', 'mixed']),
  questionType: z.enum(['mcq', 'tf', 'short', 'mixed']),
  topic: z.string().trim().max(160).optional(),
});
export const HandoutQuestion = z.object({
  type: HandoutType,
  difficulty: HandoutDifficulty,
  prompt: z.string().trim().min(8).max(500),
  options: z.array(z.string().trim().min(1).max(260)).max(4),
  answer: z.string().trim().min(1).max(500),
  explanation: z.string().trim().min(8).max(1000),
  evidence: z.string().trim().min(12).max(600),
}).transform((q) => {
  if (q.type === 'short') return q;
  const matches = q.options.filter((option) => sameTokens(option, q.answer));
  return { ...q, answer: matches.length === 1 ? matches[0] : q.answer };
}).superRefine((q, ctx) => {
  const valid = q.type === 'short' ? q.options.length === 0 :
    q.type === 'tf' ? q.options.length === 2 && q.options[0] === 'True' && q.options[1] === 'False' && q.options.includes(q.answer) :
      q.options.length === 4 && new Set(q.options.map((o) => o.toLowerCase())).size === 4 && q.options.includes(q.answer);
  if (!valid) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid answer or options.' });
});
export type HandoutQuestion = z.infer<typeof HandoutQuestion>;
export type HandoutSettings = z.infer<typeof HandoutSettings>;

export type HandoutFailure = 'schema' | 'count' | 'duplicate' | 'settings' | 'evidence' | 'mix' | 'support' | 'verifier';
export class HandoutVerificationError extends Error {
  constructor(public readonly reason: HandoutFailure, public readonly count = 0) {
    super('Handout verification failed: ' + reason);
  }
  get userMessage(): string {
    switch (this.reason) {
      case 'evidence': return 'Some source excerpts could not be matched to the extracted handout. Try again or choose a more specific chapter.';
      case 'support': return 'Some answers or explanations were not supported by the handout. Try fewer questions or a narrower topic.';
      case 'mix': return 'The handout did not produce the requested mix of questions. Try again or select a single question type or difficulty.';
      case 'count': return 'The handout did not produce enough distinct questions. Try fewer questions or another topic.';
      case 'duplicate': return 'The generated quiz contained repeated questions. Try again or choose fewer questions.';
      case 'settings': return 'The generated questions did not match the requested settings. Please try again.';
      default: return 'The generated questions could not be checked. Please try again.';
    }
  }
}

/** Match a contiguous sequence of source tokens and return the actual source wording. */
export function matchHandoutEvidence(evidence: string, excerpts: string[]): string | null {
  const wanted = tokenValues(evidence);
  if (wanted.length < 3) return null;
  for (const excerpt of excerpts) {
    const source = layoutText(excerpt);
    const tokens = sourceTokens(source);
    for (let i = 0; i <= tokens.length - wanted.length; i++) {
      if (!wanted.every((value, j) => tokens[i + j].value === value)) continue;
      const end = tokens[i + wanted.length - 1].end;
      const suffix = source.slice(end).match(/^[.,;:!?…”’"')\]]*/u)?.[0] ?? '';
      const quote = source.slice(tokens[i].start, end + suffix.length);
      return quote.length <= 600 ? quote : null;
    }
  }
  return null;
}

/** Select bounded, distributed excerpts, favoring the requested chapter or topic. */
export function handoutExcerpts(text: string, topic = ''): string[] {
  const normalized = layoutText(text).trim();
  const chunks: string[] = [];
  for (let offset = 0; offset < normalized.length; offset += 1600) {
    let start = offset, end = Math.min(offset + 1800, normalized.length);
    while (start > Math.max(0, offset - 100) && !/\s/u.test(normalized[start - 1])) start--;
    while (end < Math.min(normalized.length, offset + 1900) && !/\s/u.test(normalized[end])) end++;
    const chunk = normalized.slice(start, end).trim();
    if (chunk.length >= 60) chunks.push(chunk);
  }
  const words = topic.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  const scored = chunks.map((chunk, index) => ({
    chunk, index, score: words.filter((word) => chunk.toLowerCase().includes(word)).length,
  }));
  const candidates = words.length ? scored.filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index) : scored;
  if (candidates.length <= 8) return candidates.map((item) => item.chunk);
  if (words.length) return candidates.slice(0, 8).sort((a, b) => a.index - b.index).map((item) => item.chunk);
  return Array.from({ length: 8 }, (_, i) => candidates[Math.round(i * (candidates.length - 1) / 7)].chunk);
}

export function validateHandoutSource(excerpts: string[], count: number): boolean {
  const text = excerpts.join(' ');
  const words = text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  return text.length >= Math.max(120, count * 65) && new Set(words).size >= Math.min(35, 12 + count * 3);
}

export function groundedQuestions(value: unknown, excerpts: string[], settings: HandoutSettings): HandoutQuestion[] {
  const parsed = z.object({ questions: z.array(HandoutQuestion).max(15) }).safeParse(value);
  if (!parsed.success) throw new HandoutVerificationError('schema');
  if (parsed.data.questions.length !== settings.questionCount) throw new HandoutVerificationError('count', parsed.data.questions.length);
  const seen = new Set<string>();
  const questions = parsed.data.questions.map((q) => {
    const key = tokenValues(q.prompt).join(' ');
    if (seen.has(key)) throw new HandoutVerificationError('duplicate');
    seen.add(key);
    if ((settings.questionType !== 'mixed' && q.type !== settings.questionType) ||
      (settings.difficulty !== 'mixed' && q.difficulty !== settings.difficulty)) throw new HandoutVerificationError('settings');
    const evidence = matchHandoutEvidence(q.evidence, excerpts);
    if (!evidence) throw new HandoutVerificationError('evidence');
    return { ...q, evidence };
  });
  if (questions.length > 1 &&
    ((settings.questionType === 'mixed' && new Set(questions.map((q) => q.type)).size < 2) ||
     (settings.difficulty === 'mixed' && new Set(questions.map((q) => q.difficulty)).size < 2))) {
    throw new HandoutVerificationError('mix');
  }
  return questions;
}

/** Require one explicit verdict for every question, with no duplicate indices. */
export function verifyHandoutSupport(value: unknown, count: number): void {
  const parsed = z.object({ verdicts: z.array(z.object({
    index: z.number().int().min(0), supported: z.boolean(),
  })) }).safeParse(value);
  if (!parsed.success || parsed.data.verdicts.length !== count ||
    new Set(parsed.data.verdicts.map((v) => v.index)).size !== count ||
    parsed.data.verdicts.some((v) => v.index >= count)) throw new HandoutVerificationError('verifier');
  const unsupported = parsed.data.verdicts.filter((v) => !v.supported).length;
  if (unsupported) throw new HandoutVerificationError('support', unsupported);
}
