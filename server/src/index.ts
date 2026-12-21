import cors from 'cors';
import express, { type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import * as helmetModule from 'helmet';
import { loadConfig } from './config.js';
import { GroqServiceError, GroqStudyService } from './groqClient.js';
import { QuizSessionStore } from './quizStore.js';
import { DocumentStore, documentExcerpts } from './documents.js';
import { documentRoutes } from './documentRoutes.js';
import { HandoutQuestion, HandoutSettings, handoutExcerpts, validateHandoutSource } from './handoutQuiz.js';
import { z } from 'zod';
import {
  apiRateLimiter,
  chatRateLimiter,
  quizGenerateRateLimiter,
  quizSubmitRateLimiter,
  summarizeRateLimiter,
} from './rateLimiter.js';
import {
  ChatRequestSchema,
  FlashcardGenerateSchema,
  PlannerRequestSchema,
  QuizGenerateRequestSchema,
  QuizIdSchema,
  QuizSubmitRequestSchema,
  SummarizeRequestSchema,
} from './validation.js';

const config = loadConfig();
const groqService = new GroqStudyService(config);
const quizStore = new QuizSessionStore();
const documentStore = new DocumentStore();

const app = express();

// Security & middleware
app.disable('x-powered-by');
// Vercel's Node type checker can resolve this ESM default as a CJS namespace.
const createHelmet = helmetModule.default as unknown as () => RequestHandler;
app.use(createHelmet());

const allowedOrigins = new Set(
  config.corsOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
);

app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin / server-to-server requests with no Origin header
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error('Origin not allowed by CORS'));
    },
    methods: ['GET', 'POST', 'OPTIONS'],
  }),
);

// Larger body cap strictly for note summarization & quiz generation; chat stays tightly capped at 64kb
app.use('/api/summarize', express.json({ limit: '128kb' }));
app.use('/api/quiz/generate', express.json({ limit: '128kb' }));
app.use('/api/quiz/from-handout', express.json({ limit: '256kb' }));
app.use('/api/flashcards/generate', express.json({ limit: '128kb' }));
app.use('/api/planner/generate', express.json({ limit: '128kb' }));
app.use(express.json({ limit: '64kb' }));
app.use('/api', apiRateLimiter);
app.use('/api/documents', documentRoutes(documentStore));

app.post('/api/quiz/handout', quizGenerateRateLimiter, async (req: Request, res: Response, next: NextFunction) => {
  const parsed = HandoutSettings.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Invalid handout quiz settings.' }); return; }
  try {
    const result = await documentStore.text(parsed.data.documentId);
    if (!result || result.document.status !== 'ready') {
      res.status(404).json({ error: 'Handout text is unavailable. Select a successfully processed document.' }); return;
    }
    const excerpts = handoutExcerpts(result.text, parsed.data.topic);
    if (!validateHandoutSource(excerpts, parsed.data.questionCount)) {
      res.status(422).json({ error: 'There is insufficient readable material for these settings. Choose fewer questions, another topic, or another handout.' }); return;
    }
    const generated = await groqService.generateHandoutQuiz(excerpts, parsed.data);
    res.json({ questions: generated.questions });
  } catch (error) { next(error); }
});

app.post('/api/quiz/from-handout', quizGenerateRateLimiter, (req: Request, res: Response) => {
  const parsed = z.object({
    title: z.string().trim().min(1).max(120),
    subject: z.string().trim().min(1).max(80),
    difficulty: z.enum(['easy', 'medium', 'hard', 'mixed']),
    questions: z.array(HandoutQuestion).min(1).max(15),
  }).safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Check the edited questions and answers before starting.' }); return; }
  const { title, subject, difficulty, questions } = parsed.data;
  res.status(201).json(quizStore.create({
    title, subject, difficulty, model: 'handout',
    questions: questions.map((q) => ({
      prompt: q.prompt, options: q.options, type: q.type, answer: q.answer,
      correctIndex: q.type === 'short' ? -1 : q.options.indexOf(q.answer),
      explanation: q.explanation + '\nSource: ' + q.evidence,
    })),
  }));
});

app.get('/api/health', (_req: Request, res: Response) => {
  const status = groqService.getStatus();
  res.json({
    ok: true,
    provider: 'groq',
    configured: status.configured,
    model: status.model,
  });
});

app.post('/api/planner/generate', summarizeRateLimiter, async (req: Request, res: Response, next: NextFunction) => {
  const parsed = PlannerRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid planner request.', code: 'VALIDATION_ERROR' });
    return;
  }
  try { res.json({ slots: await groqService.generatePlan(parsed.data) }); }
  catch (error) { next(error); }
});

app.post('/api/flashcards/generate', summarizeRateLimiter, async (req: Request, res: Response, next: NextFunction) => {
  const parsed = FlashcardGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid request.', code: 'VALIDATION_ERROR' });
    return;
  }
  try { res.json({ cards: await groqService.generateFlashcards(parsed.data.notes, parsed.data.count) }); }
  catch (error) { next(error); }
});

app.post('/api/chat', chatRateLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = ChatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      res.status(400).json({
        error: firstIssue?.message ?? 'Invalid chat request payload.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const documents = [];
    for (const id of [...new Set(parsed.data.documentIds)]) {
      const item = await documentStore.text(id);
      if (!item) { res.status(400).json({ error: 'A selected document is not ready or no longer exists.' }); return; }
      documents.push({ name: item.document.name, text: documentExcerpts(item.text, parsed.data.message,
        Math.floor(12000 / parsed.data.documentIds.length)) });
    }
    const result = await groqService.createStudyReply({
      message: parsed.data.message,
      mode: parsed.data.mode,
      subject: parsed.data.subject,
      history: parsed.data.history,
      documents,
    });

    res.json({
      reply: result.reply,
      model: result.model,
      provider: 'groq',
      usage: result.usage,
      documentNames: documents.map((d) => d.name),
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/quiz/:quizId/retry', quizSubmitRateLimiter, (req: Request, res: Response) => {
  const parsed = QuizSubmitRequestSchema.extend({ missedOnly: z.boolean() }).safeParse(req.body);
  if (!QuizIdSchema.safeParse(req.params.quizId).success || !parsed.success) {
    res.status(400).json({ error: 'Invalid retry request.', code: 'VALIDATION_ERROR' });
    return;
  }
  const session = quizStore.retry(req.params.quizId as string, parsed.data.answers, parsed.data.missedOnly);
  if (!session) {
    res.status(404).json({ error: 'Quiz session unavailable. Generate a new quiz.', code: 'QUIZ_NOT_FOUND' });
    return;
  }
  res.status(201).json(session);
});

app.post(
  '/api/summarize',
  summarizeRateLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = SummarizeRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        res.status(400).json({
          error: firstIssue?.message ?? 'Invalid summarization request.',
          code: 'VALIDATION_ERROR',
        });
        return;
      }

      const result = await groqService.summarizeNotes({
        notes: parsed.data.notes,
        length: parsed.data.length,
        title: parsed.data.title,
        subject: parsed.data.subject,
      });

      res.json({
        summary: result.summary,
        importantPoints: result.importantPoints,
        keyDefinitions: result.keyDefinitions,
        takeaways: result.takeaways,
        difficultConcepts: result.difficultConcepts,
        model: result.model,
        provider: 'groq',
        usage: result.usage,
      });
    } catch (error) {
      next(error);
    }
  },
);

app.post(
  '/api/quiz/generate',
  quizGenerateRateLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = QuizGenerateRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        res.status(400).json({
          error: firstIssue?.message ?? 'Invalid quiz generation request.',
          code: 'VALIDATION_ERROR',
        });
        return;
      }

      const generated = await groqService.generateQuiz({
        notes: parsed.data.notes,
        questionCount: parsed.data.questionCount,
        difficulty: parsed.data.difficulty,
        title: parsed.data.title,
        subject: parsed.data.subject,
      });

      // Persist full quiz (with answer keys & explanations) strictly server-side
      const publicSession = quizStore.create({
        title: parsed.data.title?.trim() || 'Study Notes Quiz',
        subject: parsed.data.subject?.trim() || 'Custom Notes',
        difficulty: parsed.data.difficulty,
        model: generated.model,
        questions: generated.questions,
      });

      res.status(201).json(publicSession);
    } catch (error) {
      next(error);
    }
  },
);

app.post(
  '/api/quiz/:quizId/submit',
  quizSubmitRateLimiter,
  (req: Request, res: Response) => {
    const idParsed = QuizIdSchema.safeParse(req.params.quizId);
    if (!idParsed.success) {
      res.status(400).json({
        error: 'Invalid quiz session ID.',
        code: 'INVALID_QUIZ_ID',
      });
      return;
    }

    const bodyParsed = QuizSubmitRequestSchema.safeParse(req.body);
    if (!bodyParsed.success) {
      const firstIssue = bodyParsed.error.issues[0];
      res.status(400).json({
        error: firstIssue?.message ?? 'Invalid quiz submission payload.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const graded = quizStore.grade(
      idParsed.data,
      bodyParsed.data.answers,
      bodyParsed.data.durationSeconds,
    );

    if (!graded) {
      res.status(404).json({
        error: 'Quiz session not found or expired. Please generate a new quiz.',
        code: 'QUIZ_NOT_FOUND',
      });
      return;
    }

    res.json(graded);
  },
);

// 404 handler for unknown API routes
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.', code: 'NOT_FOUND' });
});

// Global error handler — never leak API keys or raw stack traces
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof GroqServiceError) {
    res.status(err.statusCode).json({ error: err.message, code: err.code });
    return;
  }

  if (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    err.type === 'entity.too.large'
  ) {
    res.status(413).json({
      error: 'The submitted notes are too large. Please shorten your text and try again.',
      code: 'PAYLOAD_TOO_LARGE',
    });
    return;
  }

  if (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    err.type === 'entity.parse.failed'
  ) {
    res.status(400).json({ error: 'Malformed JSON request body.', code: 'INVALID_JSON' });
    return;
  }

  if (err instanceof Error && err.message === 'Origin not allowed by CORS') {
    res.status(403).json({ error: 'Request origin is not permitted.', code: 'CORS_FORBIDDEN' });
    return;
  }

  console.error('[Server] Unhandled error:', err instanceof Error ? err.message : err);
  res.status(500).json({ error: 'Internal server error.', code: 'INTERNAL_ERROR' });
});

const server = app.listen(config.port, () => {
  const status = groqService.getStatus();
  console.log(
    `Lumina API listening on http://localhost:${config.port} (provider=groq, model=${status.model}, configured=${status.configured})`,
  );
  if (!status.configured) {
    console.warn(
      'NOTE: GROQ_API_KEY is not set in server/.env yet. AI endpoints will return 503 until configured.',
    );
  }
});

process.on('SIGINT', () => {
  server.close(() => process.exit(0));
});

process.on('SIGTERM', () => {
  server.close(() => process.exit(0));
});
