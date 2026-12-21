import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFParse } from 'pdf-parse';
import mammoth from 'mammoth';

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export type DocumentFormat = 'pdf' | 'docx' | 'txt';
export interface DocumentCourse { courseId: string; subjectId?: string }
export interface StudyDocument {
  id: string; name: string; format: DocumentFormat; size: number; uploadedAt: string;
  status: 'processing' | 'ready' | 'error'; error?: string; course?: DocumentCourse;
  characters?: number; truncated?: boolean;
}
export function documentFormat(name: string): DocumentFormat | null {
  const extension = name.split('.').pop()?.toLowerCase();
  return extension === 'pdf' || extension === 'docx' || extension === 'txt' ? extension : null;
}

export function validateDocumentContent(
  data: Buffer,
  format: DocumentFormat
): boolean {
  if (!data.length) return false;

  if (format === 'pdf') {
    return data.subarray(0, 5).toString('ascii') === '%PDF-';
  }

  if (format === 'docx') {
    // DOCX files are ZIP archives and normally start with a ZIP signature.
    return (
      data.length >= 4 &&
      data[0] === 0x50 &&
      data[1] === 0x4b &&
      data[2] === 0x03 &&
      data[3] === 0x04
    );
  }

  if (format === 'txt') {
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(data);
      return true;
    } catch {
      return false;
    }
  }

  return false;
}

export async function extractDocumentText(data: Buffer, format: DocumentFormat): Promise<string> {
  if (!data.length) throw new Error('The document is empty.');
  let text: string;
  try {
    if (format === 'txt') text = new TextDecoder('utf-8', { fatal: true }).decode(data);
    else if (format === 'docx') text = (await mammoth.extractRawText({ buffer: data })).value;
    else {
      const parser = new PDFParse({ data: new Uint8Array(data) });
      try { text = (await parser.getText()).text; } finally { await parser.destroy(); }
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : '';
    if (/password|encrypt/i.test(detail)) throw new Error('This document is encrypted. Upload an unlocked copy.');
    throw new Error('The document could not be read. Check that it is a valid, readable ' + format.toUpperCase() + ' file.');
  }
  text = text.replace(/\r\n/g, '\n').replace(/\0/g, '').trim();
  if (!text) throw new Error('No readable text was found. Scanned PDFs need a text layer.');
  return text;
}

export class DocumentStore {
  private readonly root: string;
  private readonly processing = new Set<string>();
  private readonly locks = new Map<string, Promise<void>>();

  private async withLock<T>(
    id: string,
    operation: () => Promise<T>
  ): Promise<T> {
    const previous = this.locks.get(id) ?? Promise.resolve();

    let release!: () => void;

    const current = new Promise<void>((resolve) => {
      release = resolve;
    });

    this.locks.set(id, current);

    await previous;

    try {
      return await operation();
    } finally {
      release();

      if (this.locks.get(id) === current) {
        this.locks.delete(id);
      }
    }
  }
  constructor(root = fileURLToPath(new URL('../data/documents/', import.meta.url))) { this.root = root; }
  private async entries(): Promise<StudyDocument[]> {
    await mkdir(this.root, { recursive: true });
    const entries = await readdir(this.root, { withFileTypes: true });
    const result: StudyDocument[] = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      try { result.push(JSON.parse(await readFile(join(this.root, entry.name, 'metadata.json'), 'utf8')) as StudyDocument); }
      catch { /* Ignore incomplete entries. */ }
    }
    return result.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  }
  private async directory(id: string): Promise<string | null> {
    await mkdir(this.root, { recursive: true });
    for (const entry of await readdir(this.root, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name === id) return join(this.root, entry.name);
    }
    return null;
  }
  async list(): Promise<StudyDocument[]> {
    const docs = await this.entries();
    const result: StudyDocument[] = [];

    for (const doc of docs) {
      // Keep active uploads visible as processing.
      if (this.processing.has(doc.id)) {
        result.push(doc);
        continue;
      }

      // Lock access while checking and updating metadata.
      const current = await this.withLock(doc.id, async () => {
        const latest = (await this.entries()).find(
          (item) => item.id === doc.id
        );

        if (!latest) return null;

        // Detect uploads interrupted by a server restart.
        if (latest.status === 'processing' && !this.processing.has(latest.id)) {
          latest.status = 'error';
          latest.error = 'Processing was interrupted. Delete and upload this document again.';

          const dir = await this.directory(latest.id);

          if (dir) {
            await writeFile(
              join(dir, 'metadata.json'),
              JSON.stringify(latest),
              'utf8'
            );
          }
        }

        return latest;
      });

      if (current) {
        result.push(current);
      }
    }

    return result.sort(
      (a, b) => b.uploadedAt.localeCompare(a.uploadedAt)
    );
  }
  async upload(
    name: string,
    data: Buffer,
    course?: DocumentCourse
  ): Promise<StudyDocument> {
    const format = documentFormat(name);

    if (!format) {
      throw new Error('Choose a PDF, DOCX or TXT file.');
    }

    if (!data.length || data.length > MAX_DOCUMENT_BYTES) {
      throw new Error('Files must be between 1 byte and 10 MB.');
    }

    if (!validateDocumentContent(data, format)) {
      throw new Error('The file contents do not match the selected document format.');
    }

    const id = randomUUID();
    const dir = join(this.root, id);

    const doc: StudyDocument = {
      id,
      name: name.trim().slice(0, 200) || 'Document',
      format,
      size: data.length,
      uploadedAt: new Date().toISOString(),
      status: 'processing',
      course
    };

    this.processing.add(id);

    try {
      return await this.withLock(id, async () => {
        await mkdir(dir, { recursive: true });

        await writeFile(join(dir, 'original'), data);
        await writeFile(join(dir, 'metadata.json'), JSON.stringify(doc), 'utf8');

        let text: string;

        try {
          text = await extractDocumentText(data, format);
        } catch (error) {
          doc.status = 'error';
          doc.error = error instanceof Error
            ? error.message
            : 'Document processing failed.';

          await writeFile(
            join(dir, 'metadata.json'),
            JSON.stringify(doc),
            'utf8'
          );

          return doc;
        }

        const limit = 2_000_000;

        await writeFile(
          join(dir, 'text.txt'),
          text.slice(0, limit),
          'utf8'
        );

        doc.status = 'ready';
        doc.characters = Math.min(text.length, limit);
        doc.truncated = text.length > limit;

        await writeFile(
          join(dir, 'metadata.json'),
          JSON.stringify(doc),
          'utf8'
        );

        return doc;
      });
    } catch (error) {
      await rm(dir, { recursive: true, force: true }).catch(() => { });
      throw error;
    } finally {
      this.processing.delete(id);
    }
  }
  async update(id: string, name: string, course?: DocumentCourse): Promise<StudyDocument | null> {
    return this.withLock(id, async () => {
      if (this.processing.has(id)) {
        throw new Error('This document is still processing. Try again later.');
      }

      const doc = (await this.entries()).find((d) => d.id === id);
      const dir = await this.directory(id);

      if (!doc || !dir) return null;

      const next = {
        ...doc,
        name: name.trim().slice(0, 200) || doc.name,
        course
      };

      await writeFile(join(dir, 'metadata.json'), JSON.stringify(next), 'utf8');

      return next;
    });
  }
  async text(id: string): Promise<{ document: StudyDocument; text: string } | null> {
    return this.withLock(id, async () => {
      const doc = (await this.entries()).find((d) => d.id === id);
      const dir = await this.directory(id);

      if (!doc || !dir || doc.status !== 'ready') return null;

      return {
        document: doc,
        text: await readFile(join(dir, 'text.txt'), 'utf8')
      };
    });
  }
  async original(id: string): Promise<{ document: StudyDocument; data: Buffer } | null> {
    return this.withLock(id, async () => {
      const doc = (await this.entries()).find((d) => d.id === id);
      const dir = await this.directory(id);

      if (!doc || !dir) return null;

      return {
        document: doc,
        data: await readFile(join(dir, 'original'))
      };
    });
  }
  async delete(id: string): Promise<boolean> {
    return this.withLock(id, async () => {
      if (this.processing.has(id)) {
        throw new Error('This document is still processing. Try again later.');
      }

      const dir = await this.directory(id);

      if (!dir) return false;

      await rm(dir, { recursive: true, force: true });

      return true;
    });
  }
}

export function documentExcerpts(text: string, question: string, limit = 12000): string {
  const words = new Set(question.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);
  const chunks: { text: string; index: number; score: number }[] = [];
  for (let i = 0; i < text.length; i += 3000) {
    const chunk = text.slice(i, i + 3400);
    const lower = chunk.toLowerCase();
    chunks.push({ text: chunk, index: i, score: [...words].filter((w) => lower.includes(w)).length });
  }
  return chunks.sort((a, b) => b.score - a.score || a.index - b.index)
    .map((c) => c.text).join('\n\n').slice(0, limit);
}
