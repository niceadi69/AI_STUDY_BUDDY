export const MAX_UPLOADED_NOTES_CHARS = 120_000;

/** Split at paragraph or word boundaries where possible, without dropping text. */
export function splitNotes(text: string, limit: number): string[] {
  if (!Number.isInteger(limit) || limit < 2) throw new Error('Invalid section size.');
  const chunks: string[] = [];
  let remaining = text.trim();
  while (remaining.length > limit) {
    let end = remaining.lastIndexOf('\n', limit);
    if (end < limit * 0.65) end = remaining.lastIndexOf(' ', limit);
    if (end < limit * 0.65) end = limit;
    // Avoid splitting a UTF-16 surrogate pair.
    if (/[\uD800-\uDBFF]/.test(remaining[end - 1])) end--;
    chunks.push(remaining.slice(0, end).trim());
    remaining = remaining.slice(end).trimStart();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}
