import Groq from 'groq-sdk';
import type { ServerConfig } from './config.js';
import type { HistoryMessage, TutorMode } from './validation.js';

export class GroqServiceError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.name = 'GroqServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const MODE_INSTRUCTIONS: Record<TutorMode, string> = {
  tutor:
    'Explain concepts clearly and intuitively using short headings (####), concise bullet points, helpful analogies, and a brief follow-up question or study tip in a blockquote (>).',
  socratic:
    'Use the Socratic method: give concise scaffolding hints, avoid immediately handing over the full final answer when guiding problem-solving, and end with one targeted question that checks the student’s reasoning.',
  exam:
    'Focus on high-yield, exam-ready facts: definitions, comparisons, formulas/steps, and common exam traps highlighted in a blockquote (>).',
  quick:
    'Be ultra-concise (3–6 sentences or a tight bullet list). Deliver the core takeaway immediately without fluff.',
};

function buildSystemPrompt(mode: TutorMode, subject?: string): string {
  const subjectLine = subject && subject !== 'General' ? `Current course/subject focus: ${subject}.` : '';
  return [
    'You are Lumina, a warm, rigorous AI Study Buddy helping a university student truly understand their coursework.',
    subjectLine,
    MODE_INSTRUCTIONS[mode],
    'Use clean Markdown formatting compatible with a lightweight renderer: #### headings, **bold**, *italic*, `inline code`, fenced ```code``` blocks, unordered (-) or ordered (1.) lists, and > blockquotes. Do not use Markdown tables or raw HTML.',
    'Always build on prior messages in the conversation so follow-up questions feel seamless and contextual.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export interface ChatCompletionResult {
  reply: string;
  model: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export class GroqStudyService {
  private readonly config: ServerConfig;
  private client: Groq | null = null;

  constructor(config: ServerConfig) {
    this.config = config;
    if (config.isGroqConfigured) {
      this.client = new Groq({ apiKey: config.groqApiKey });
    }
  }

  public getStatus() {
    return {
      configured: this.config.isGroqConfigured,
      model: this.config.groqModel,
    };
  }

  public async createStudyReply(params: {
    message: string;
    mode: TutorMode;
    subject?: string;
    history: HistoryMessage[];
  }): Promise<ChatCompletionResult> {
    if (!this.client || !this.config.isGroqConfigured) {
      throw new GroqServiceError(
        'Groq API key is not configured on the server yet. Add your GROQ_API_KEY to server/.env and restart the backend.',
        503,
        'GROQ_NOT_CONFIGURED',
      );
    }

    const messages: Groq.Chat.ChatCompletionMessageParam[] = [
      {
        role: 'system',
        content: buildSystemPrompt(params.mode, params.subject),
      },
      ...params.history.slice(-16).map((item) => ({
        role: item.role,
        content: item.content,
      })),
      {
        role: 'user',
        content: params.message,
      },
    ];

    try {
      const completion = await this.client.chat.completions.create({
        model: this.config.groqModel,
        messages,
        temperature: params.mode === 'exam' ? 0.45 : params.mode === 'quick' ? 0.4 : 0.65,
        max_completion_tokens: 2048,
      });

      const reply = completion.choices[0]?.message?.content?.trim() ?? '';
      if (!reply) {
        throw new GroqServiceError(
          'Groq returned an empty response. Please try rephrasing your question.',
          502,
          'GROQ_EMPTY_RESPONSE',
        );
      }

      return {
        reply,
        model: completion.model || this.config.groqModel,
        usage: completion.usage
          ? {
              promptTokens: completion.usage.prompt_tokens,
              completionTokens: completion.usage.completion_tokens,
              totalTokens: completion.usage.total_tokens,
            }
          : undefined,
      };
    } catch (error) {
      if (error instanceof GroqServiceError) {
        throw error;
      }

      const status =
        typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number'
          ? error.status
          : 500;

      if (status === 401 || status === 403) {
        throw new GroqServiceError(
          'Groq rejected the configured API key. Verify GROQ_API_KEY in server/.env.',
          401,
          'GROQ_AUTH_ERROR',
        );
      }
      if (status === 404) {
        throw new GroqServiceError(
          `The configured model "${this.config.groqModel}" is unavailable on your Groq account. Update GROQ_MODEL in server/.env (for example: openai/gpt-oss-20b or openai/gpt-oss-120b).`,
          404,
          'GROQ_MODEL_NOT_FOUND',
        );
      }
      if (status === 429) {
        throw new GroqServiceError(
          'Groq rate limit reached. Please wait a moment and try again.',
          429,
          'GROQ_RATE_LIMIT',
        );
      }

      const detail =
        error instanceof Error ? error.message : 'Unexpected upstream error while calling Groq.';
      console.error('[GroqStudyService] Upstream error:', detail);

      throw new GroqServiceError(
        'Could not reach Groq right now. Please try again in a moment.',
        502,
        'GROQ_UPSTREAM_ERROR',
      );
    }
  }
}
