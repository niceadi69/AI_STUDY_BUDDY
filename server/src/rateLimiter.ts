import { rateLimit } from 'express-rate-limit';

export const chatRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: 'Too many chat requests. Please wait a minute before sending another question.',
    code: 'RATE_LIMITED',
  },
});

export const summarizeRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: 'Too many summarize requests. Please wait a minute before summarizing more notes.',
    code: 'RATE_LIMITED',
  },
});

export const quizGenerateRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 8,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: 'Too many quiz generation requests. Please wait a minute before creating another quiz.',
    code: 'RATE_LIMITED',
  },
});

export const quizSubmitRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: 'Too many quiz submissions. Please wait a moment and try again.',
    code: 'RATE_LIMITED',
  },
});

export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 90,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: 'Rate limit exceeded. Please slow down and try again shortly.',
    code: 'RATE_LIMITED',
  },
});
