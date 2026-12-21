import { z } from 'zod';

export const TutorModeSchema = z.enum(['tutor', 'socratic', 'exam', 'quick']);

export const HistoryMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z
    .string()
    .trim()
    .min(1, 'Message content cannot be empty.')
    .max(6000, 'Each history message must be 6,000 characters or fewer.'),
});

export const ChatRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Please enter a message before sending.')
    .max(4000, 'Message must be 4,000 characters or fewer.'),
  mode: TutorModeSchema.optional().default('tutor'),
  subject: z.string().trim().max(80).optional(),
  history: z
    .array(HistoryMessageSchema)
    .max(24, 'Conversation history is limited to the most recent 24 messages.')
    .optional()
    .default([]),
});

export const MAX_NOTES_CHARS = 24000;
export const MIN_NOTES_CHARS = 30;
export const MIN_QUIZ_NOTES_CHARS = 40;

export const SummaryLengthSchema = z.enum(['short', 'medium', 'detailed']);

export const SummarizeRequestSchema = z.object({
  notes: z
    .string()
    .trim()
    .min(MIN_NOTES_CHARS, `Please paste at least ${MIN_NOTES_CHARS} characters of study notes.`)
    .max(MAX_NOTES_CHARS, `Study notes must be ${MAX_NOTES_CHARS.toLocaleString()} characters or fewer.`),
  length: SummaryLengthSchema.optional().default('medium'),
  title: z.string().trim().max(120, 'Title must be 120 characters or fewer.').optional(),
  subject: z.string().trim().max(80, 'Subject must be 80 characters or fewer.').optional(),
});

export const SummarizeResponseSchema = z.object({
  summary: z.string().trim().min(1).max(3000),
  importantPoints: z.array(z.string().trim().min(1).max(600)).min(1).max(12),
  keyDefinitions: z
    .array(
      z.object({
        term: z.string().trim().min(1).max(120),
        definition: z.string().trim().min(1).max(600),
      }),
    )
    .max(12),
  takeaways: z.array(z.string().trim().min(1).max(500)).min(1).max(10),
  difficultConcepts: z
    .array(
      z.object({
        concept: z.string().trim().min(1).max(140),
        simpleExplanation: z.string().trim().min(1).max(700),
      }),
    )
    .max(8),
});

export const QuizDifficultySchema = z.enum(['easy', 'medium', 'hard']);
export const QuizQuestionCountSchema = z.union([z.literal(5), z.literal(10), z.literal(15)]);

export const QuizGenerateRequestSchema = z.object({
  notes: z
    .string()
    .trim()
    .min(MIN_QUIZ_NOTES_CHARS, `Please paste at least ${MIN_QUIZ_NOTES_CHARS} characters of study notes.`)
    .max(MAX_NOTES_CHARS, `Study notes must be ${MAX_NOTES_CHARS.toLocaleString()} characters or fewer.`),
  questionCount: QuizQuestionCountSchema.default(5),
  difficulty: QuizDifficultySchema.default('medium'),
  title: z.string().trim().max(120, 'Title must be 120 characters or fewer.').optional(),
  subject: z.string().trim().max(80, 'Subject must be 80 characters or fewer.').optional(),
});

export const GeneratedQuestionSchema = z
  .object({
    prompt: z.string().trim().min(10).max(500),
    options: z.tuple([
      z.string().trim().min(1).max(260),
      z.string().trim().min(1).max(260),
      z.string().trim().min(1).max(260),
      z.string().trim().min(1).max(260),
    ]),
    correctIndex: z.number().int().min(0).max(3),
    explanation: z.string().trim().min(8).max(600),
  })
  .refine(
    (q) => new Set(q.options.map((opt) => opt.trim().toLowerCase())).size === 4,
    { message: 'Each question must have 4 distinct answer options.' },
  );

export const GeneratedQuizResponseSchema = z.object({
  questions: z.array(GeneratedQuestionSchema).min(1).max(15),
});

export const QuizIdSchema = z.string().uuid('Invalid quiz session ID.');

export const QuizSubmitRequestSchema = z.object({
  answers: z.record(z.string().max(32), z.number().int().min(0).max(3)).default({}),
  durationSeconds: z.number().finite().min(0).max(7200).optional().default(0),
});

export type TutorMode = z.infer<typeof TutorModeSchema>;
export type HistoryMessage = z.infer<typeof HistoryMessageSchema>;
export type ChatRequestPayload = z.infer<typeof ChatRequestSchema>;
export type SummaryLength = z.infer<typeof SummaryLengthSchema>;
export type SummarizeRequestPayload = z.infer<typeof SummarizeRequestSchema>;
export type StructuredSummaryData = z.infer<typeof SummarizeResponseSchema>;
export type QuizDifficulty = z.infer<typeof QuizDifficultySchema>;
export type QuizQuestionCount = z.infer<typeof QuizQuestionCountSchema>;
export type GeneratedQuizQuestion = z.infer<typeof GeneratedQuestionSchema>;
