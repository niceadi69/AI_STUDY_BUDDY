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

export type TutorMode = z.infer<typeof TutorModeSchema>;
export type HistoryMessage = z.infer<typeof HistoryMessageSchema>;
export type ChatRequestPayload = z.infer<typeof ChatRequestSchema>;
