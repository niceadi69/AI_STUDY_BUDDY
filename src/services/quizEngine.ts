import { TOPIC_QUIZ_BANK } from '../data/sampleData.ts';
import type {
  QuizDifficulty,
  QuizQuestion,
  QuizSession,
  QuizSourceMode,
} from '../types/study.ts';

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface GenerateQuizConfig {
  sourceMode: QuizSourceMode;
  topic: string;
  notesText?: string;
  notesTitle?: string;
  questionCount: number;
  difficulty: QuizDifficulty;
}

const NOTE_STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'are', 'from', 'into', 'also', 'such',
  'have', 'has', 'had', 'were', 'was', 'will', 'would', 'could', 'should', 'their',
  'there', 'these', 'those', 'they', 'them', 'when', 'where', 'which', 'while', 'about',
  'because', 'however', 'therefore', 'thus', 'does', 'being', 'been', 'some', 'other',
  'used', 'using', 'more', 'most', 'less', 'many', 'much', 'very', 'only', 'just',
  'each', 'both', 'during', 'through', 'between', 'under', 'after', 'before',
]);

function generateQuestionsFromNotes(
  text: string,
  count: number,
  difficulty: QuizDifficulty,
  topicLabel: string,
): QuizQuestion[] {
  const sentences = text
    .replace(/\r?\n+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 38 && s.length <= 260);

  if (sentences.length === 0) {
    return generateTopicQuestions('Computer Science', count, difficulty);
  }

  // Collect candidate vocabulary words for distractors
  const vocab = Array.from(
    new Set(
      text
        .replace(/[^a-zA-Z0-9\s-]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 5 && !NOTE_STOP_WORDS.has(w.toLowerCase())),
    ),
  );

  const selected = shuffle(sentences).slice(0, Math.min(count, sentences.length));
  const questions: QuizQuestion[] = [];

  selected.forEach((sentence, idx) => {
    const candidates = sentence
      .replace(/[^a-zA-Z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 5 && !NOTE_STOP_WORDS.has(w.toLowerCase()));

    if (candidates.length === 0) return;

    const makeTrueFalse = idx % 3 === 2 && vocab.length >= 4;

    if (makeTrueFalse) {
      const isTrue = idx % 2 === 0;
      const targetWord = candidates[Math.floor(candidates.length / 2)];
      const wrongWord = vocab.find((v) => v.toLowerCase() !== targetWord.toLowerCase()) ?? 'entropy';
      const statement = isTrue
        ? sentence
        : sentence.replace(new RegExp(`\\b${escapeRegex(targetWord)}\\b`), wrongWord);

      questions.push({
        id: `note-q-${Date.now()}-${idx}`,
        type: 'tf',
        prompt: `True or False: ${statement}`,
        options: ['True', 'False'],
        correctIndex: isTrue ? 0 : 1,
        explanation: isTrue
          ? 'This statement accurately reflects the source notes.'
          : `In the original notes, "${targetWord}" appears here rather than "${wrongWord}".`,
        difficulty,
        topic: topicLabel,
      });
    } else {
      const answer = candidates.reduce((best, curr) => (curr.length > best.length ? curr : best), candidates[0]);
      const blanked = sentence.replace(new RegExp(`\\b${escapeRegex(answer)}\\b`, 'i'), '________');
      const distractors = shuffle(
        vocab.filter((w) => w.toLowerCase() !== answer.toLowerCase()),
      ).slice(0, 3);

      while (distractors.length < 3) {
        distractors.push(['equilibrium', 'gradient', 'synthesis', 'heuristic'][distractors.length]);
      }

      const rawOptions = shuffle([answer, ...distractors]);
      const correctIndex = rawOptions.findIndex((opt) => opt.toLowerCase() === answer.toLowerCase());

      questions.push({
        id: `note-q-${Date.now()}-${idx}`,
        type: 'mcq',
        prompt: `Fill in the blank based on your notes: "${blanked}"`,
        options: rawOptions,
        correctIndex: correctIndex >= 0 ? correctIndex : 0,
        explanation: `Original excerpt: "${sentence}"`,
        difficulty,
        topic: topicLabel,
      });
    }
  });

  // Pad with bank questions if notes were very short
  if (questions.length < count) {
    const extras = generateTopicQuestions('Computer Science', count - questions.length, difficulty);
    questions.push(...extras);
  }

  return questions.slice(0, count);
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function generateTopicQuestions(
  topic: string,
  count: number,
  difficulty: QuizDifficulty,
): QuizQuestion[] {
  const bank = TOPIC_QUIZ_BANK[topic] ?? TOPIC_QUIZ_BANK['Computer Science'];
  const exact = bank.filter((q) => q.difficulty === difficulty);
  const rest = bank.filter((q) => q.difficulty !== difficulty);
  const prioritized = [...shuffle(exact), ...shuffle(rest)];
  return prioritized.slice(0, Math.min(count, prioritized.length));
}

export function createQuizSession(config: GenerateQuizConfig): QuizSession {
  const { sourceMode, topic, notesText = '', notesTitle = '', questionCount, difficulty } = config;
  const isFromNotes = sourceMode === 'notes' && notesText.trim().length >= 40;

  const questions = isFromNotes
    ? generateQuestionsFromNotes(notesText, questionCount, difficulty, notesTitle || 'Custom Notes')
    : generateTopicQuestions(topic, questionCount, difficulty);

  return {
    id: `quiz-${Date.now()}`,
    title: isFromNotes
      ? `${notesTitle || 'Custom Notes'} Quiz`
      : `${topic} Practice`,
    subject: isFromNotes ? notesTitle || 'Custom Notes' : topic,
    difficulty,
    sourceMode: isFromNotes ? 'notes' : 'topic',
    questions,
    createdAt: new Date().toISOString(),
  };
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
