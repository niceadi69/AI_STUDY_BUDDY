import type { Candidate } from './planner.ts';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') ?? '';
export async function generatePlan(candidates: Candidate[], dates: string[], capacity: Record<string, number>,
  remaining: number, recent: string[], signal?: AbortSignal): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(API_BASE + '/api/planner/generate', { method: 'POST', signal,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        candidates: candidates.map(({ id, title, minutes, priority, deadline }) => ({
          id, title: title.slice(0, 200), minutes, priority, deadline,
        })), dates, capacity, remaining, recent: recent.map((s) => s.slice(0, 200)).slice(0, 10),
      }),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('The study server could not be reached.');
  }
  let body: unknown;
  try { body = await response.json(); } catch { throw new Error('The server returned an invalid plan.'); }
  if (!response.ok) throw new Error(typeof body === 'object' && body !== null && 'error' in body &&
    typeof body.error === 'string' ? body.error : 'AI planning failed.');
  return typeof body === 'object' && body !== null && 'slots' in body ? body.slots : null;
}
