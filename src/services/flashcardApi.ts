const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') ?? '';
export interface GeneratedCard { front: string; back: string }

export async function generateFlashcards(notes: string, count: 5 | 10, signal?: AbortSignal): Promise<GeneratedCard[]> {
  let response: Response;
  try {
    response = await fetch(API_BASE + '/api/flashcards/generate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ notes, count }), signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('Cannot reach the study server. Check that it is running and try again.');
  }
  let body: unknown;
  try { body = await response.json(); } catch { throw new Error('The server returned an invalid response. Please try again.'); }
  if (!response.ok) {
    const message = typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string' ? body.error : null;
    throw new Error(message ?? 'Flashcard generation failed. Please try again.');
  }
  const cards = typeof body === 'object' && body !== null && 'cards' in body ? body.cards : null;
  if (!Array.isArray(cards) || cards.length !== count || !cards.every((c: unknown) =>
    typeof c === 'object' && c !== null && 'front' in c && typeof c.front === 'string' && !!c.front.trim() &&
    'back' in c && typeof c.back === 'string' && !!c.back.trim())) {
    throw new Error('The server returned invalid flashcards. Please try again.');
  }
  return cards as GeneratedCard[];
}
