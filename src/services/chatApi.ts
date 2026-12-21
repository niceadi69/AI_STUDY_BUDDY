import type { ChatMessage, TutorMode } from '../types/study.ts';

export interface BackendHealth {
  ok: boolean;
  provider: 'groq';
  configured: boolean;
  model: string;
}

export interface ChatApiRequest {
  message: string;
  mode: TutorMode;
  subject?: string;
  history: Pick<ChatMessage, 'role' | 'content'>[];
  documentIds?: string[];
}

export interface ChatApiResponse {
  reply: string;
  model: string;
  provider: 'groq';
  documentNames?: string[];
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export class ChatApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'ChatApiError';
    this.status = status;
    this.code = code;
  }
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') ?? '';

export async function fetchBackendHealth(): Promise<BackendHealth | null> {
  try {
    const response = await fetch(`${API_BASE}/api/health`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as BackendHealth;
    return data;
  } catch {
    return null;
  }
}

export async function sendChatToGroq(
  payload: ChatApiRequest,
  signal?: AbortSignal,
): Promise<ChatApiResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    throw new ChatApiError(
      'Cannot reach the Express backend server. Start it with "npm run dev" inside server/ (or "npm run dev:server").',
      0,
      'NETWORK_ERROR',
    );
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const errObj =
      typeof body === 'object' && body !== null ? (body as { error?: unknown; code?: unknown }) : {};
    const message =
      typeof errObj.error === 'string' && errObj.error.trim()
        ? errObj.error
        : `Request failed with status ${response.status}.`;
    const code = typeof errObj.code === 'string' ? errObj.code : 'HTTP_ERROR';
    throw new ChatApiError(message, response.status, code);
  }

  const data = body as Partial<ChatApiResponse>;
  if (typeof data?.reply !== 'string' || !data.reply.trim()) {
    throw new ChatApiError(
      'The server returned an empty reply from Groq. Please try again.',
      502,
      'EMPTY_REPLY',
    );
  }

  return {
    reply: data.reply,
    model: typeof data.model === 'string' ? data.model : 'groq',
    provider: 'groq',
    documentNames: Array.isArray(data.documentNames) ? data.documentNames : undefined,
    usage: data.usage,
  };
}
