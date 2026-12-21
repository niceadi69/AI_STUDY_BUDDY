import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Always load server/.env regardless of the working directory used to launch Node
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const DEFAULT_MODEL = 'openai/gpt-oss-20b';

export interface ServerConfig {
  port: number;
  corsOrigin: string;
  groqApiKey: string;
  groqModel: string;
  isGroqConfigured: boolean;
}

function parsePort(raw: string | undefined): number {
  const parsed = Number(raw);
  if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) {
    return parsed;
  }
  return 3001;
}

function isRealApiKey(key: string): boolean {
  const trimmed = key.trim();
  if (!trimmed) return false;
  if (trimmed === 'your_groq_api_key_here') return false;
  return trimmed.length >= 16;
}

export function loadConfig(): ServerConfig {
  const groqApiKey = (process.env.GROQ_API_KEY ?? '').trim();
  const groqModel = (process.env.GROQ_MODEL ?? '').trim() || DEFAULT_MODEL;
  const corsOrigin = (process.env.CORS_ORIGIN ?? '').trim() || 'http://localhost:5173';

  return {
    port: parsePort(process.env.PORT),
    corsOrigin,
    groqApiKey,
    groqModel,
    isGroqConfigured: isRealApiKey(groqApiKey),
  };
}
