import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { loadConfig } from './config.js';
import { GroqServiceError, GroqStudyService } from './groqClient.js';
import { apiRateLimiter, chatRateLimiter } from './rateLimiter.js';
import { ChatRequestSchema } from './validation.js';

const config = loadConfig();
const groqService = new GroqStudyService(config);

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
      'NOTE: GROQ_API_KEY is not set in server/.env yet. /api/chat will return 503 until configured.',
    );
  }
});

process.on('SIGINT', () => {
  server.close(() => process.exit(0));
});

process.on('SIGTERM', () => {
  server.close(() => process.exit(0));
});
