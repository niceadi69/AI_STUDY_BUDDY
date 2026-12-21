import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { loadConfig } from './config.js';
import { GroqServiceError, GroqStudyService } from './groqClient.js';
import { QuizSessionStore } from './quizStore.js';
import {
  apiRateLimiter,
  chatRateLimiter,
  quizGenerateRateLimiter,
  quizSubmitRateLimiter,
  summarizeRateLimiter,
} from './rateLimiter.js';
import {
  ChatRequestSchema,
  QuizGenerateRequestSchema,
  QuizIdSchema,
  QuizSubmitRequestSchema,
  SummarizeRequestSchema,
} from './validation.js';

const config = loadConfig();
const groqService = new GroqStudyService(config);
const quizStore = new QuizSessionStore();

const app = express();

// Security & middleware
app.disable('x-powered-by');
app.use(helmet());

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
app.use(express.json({ limit: '64kb' }));
app.use('/api', apiRateLimiter);

app.get('/api/health', (_req: Request, res: Response) => {
  const status = groqService.getStatus();
  res.json({
    ok: true,
    provider: 'groq',
    configured: status.configured,
    model: status.model,
  });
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

    const result = await groqService.createStudyReply({
      message: parsed.data.message,
      mode: parsed.data.mode,
      subject: parsed.data.subject,
      history: parsed.data.history,
    });

    res.json({
      reply: result.reply,
      model: result.model,
      provider: 'groq',
      usage: result.usage,
    });
  } catch (error) {
    next(error);
  }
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
