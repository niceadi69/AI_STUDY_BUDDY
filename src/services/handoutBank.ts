export type HandoutDifficulty = 'easy' | 'medium' | 'hard' | 'mixed';
export type HandoutType = 'mcq' | 'tf' | 'short' | 'mixed';
export interface HandoutSettings {
  documentId: string;
  questionCount: number;
  difficulty: HandoutDifficulty;
  questionType: HandoutType;
  topic?: string;
}
export interface HandoutQuestion {
  type: Exclude<HandoutType, 'mixed'>;
  difficulty: Exclude<HandoutDifficulty, 'mixed'>;
  prompt: string;
  options: string[];
  answer: string;
  explanation: string;
  evidence: string;
}
export interface QuestionBankEntry {
  id: string;
  courseId: string;
  documentId: string;
  title: string;
  createdAt: string;
  difficulty: HandoutDifficulty;
  questions: HandoutQuestion[];
}
const KEY = 'lumina_handout_question_bank_v1';
const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const text = (v: unknown, max: number): v is string => typeof v === 'string' && !!v.trim() && v.length <= max;
const difficulty = (v: unknown): v is HandoutDifficulty => v === 'easy' || v === 'medium' || v === 'hard' || v === 'mixed';

export function validHandoutQuestion(v: unknown): v is HandoutQuestion {
  if (!object(v) || !(v.type === 'mcq' || v.type === 'tf' || v.type === 'short') ||
    !(v.difficulty === 'easy' || v.difficulty === 'medium' || v.difficulty === 'hard') ||
    !text(v.prompt, 500) || v.prompt.trim().length < 8 || !text(v.answer, 500) ||
    !text(v.explanation, 1000) || v.explanation.trim().length < 8 ||
    !text(v.evidence, 600) || v.evidence.trim().length < 12 || !Array.isArray(v.options) ||
    !v.options.every((o: unknown) => text(o, 260))) return false;
  return v.type === 'short' ? v.options.length === 0 : v.type === 'tf'
    ? v.options.join('|') === 'True|False' && v.options.includes(v.answer)
    : v.options.length === 4 && new Set(v.options.map((o: string) => o.toLowerCase())).size === 4 && v.options.includes(v.answer);
}
export function parseHandoutQuestions(v: unknown): HandoutQuestion[] {
  if (!Array.isArray(v) || !v.length || v.length > 15 || !v.every(validHandoutQuestion)) {
    throw new Error('The generated questions are invalid. Please try again.');
  }
  return v;
}
export function parseQuestionBank(raw: string | null): QuestionBankEntry[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.filter((v: unknown): v is QuestionBankEntry => object(v) &&
      text(v.id, 100) && text(v.courseId, 150) && text(v.documentId, 100) &&
      text(v.title, 120) && text(v.createdAt, 50) && difficulty(v.difficulty) &&
      Array.isArray(v.questions) && v.questions.length > 0 && v.questions.length <= 15 &&
      v.questions.every(validHandoutQuestion));
  } catch { return []; }
}
export function readQuestionBank(): QuestionBankEntry[] {
  try { return parseQuestionBank(localStorage.getItem(KEY)); } catch { return []; }
}
export function writeQuestionBank(entries: QuestionBankEntry[]): void {
  // Surface storage failures to the caller so a failed save is never reported as successful.
  const raw = localStorage.getItem(KEY);
  if (raw && parseQuestionBank(raw).length === 0 && raw !== '[]') {
    localStorage.setItem(KEY + '_backup', raw);
  }
  localStorage.setItem(KEY, JSON.stringify(entries));
}
