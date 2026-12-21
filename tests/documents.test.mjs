import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { DocumentStore, documentFormat, extractDocumentText, MAX_DOCUMENT_BYTES } from '../server/src/documents.ts';

test('extracts readable PDF, DOCX and UTF-8 text', async () => {
  for (const format of ['pdf', 'docx']) {
    const data = await readFile(new URL('./fixtures/sample.' + format, import.meta.url));
    assert.match(await extractDocumentText(data, format), /Cells produce energy through respiration/);
  }
  assert.equal(await extractDocumentText(Buffer.from('Study notes\r\nSecond line'), 'txt'), 'Study notes\nSecond line');
});

test('reports empty and unreadable documents', async () => {
  await assert.rejects(extractDocumentText(Buffer.alloc(0), 'txt'), /empty/);
  await assert.rejects(extractDocumentText(Buffer.from('Not a document'), 'docx'), /could not be read/);
  await assert.rejects(extractDocumentText(Buffer.from('Not a document'), 'pdf'), /could not be read/);
  assert.equal(documentFormat('notes.csv'), null);
  const store = new DocumentStore();
  await assert.rejects(store.upload('notes.txt', Buffer.alloc(MAX_DOCUMENT_BYTES + 1)), /10 MB/);
});

test('document metadata and text survive a new store instance', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'lumina-doc-test-'));
  try {
    const store = new DocumentStore(dir);
    const doc = await store.upload('Notes.txt', Buffer.from('Cells produce energy.'), { courseId: 'c', subjectId: 's' });
    assert.equal(doc.status, 'ready');
    const reopened = new DocumentStore(dir);
    assert.equal((await reopened.list()).length, 1);
    assert.equal((await reopened.text(doc.id)).text, 'Cells produce energy.');
    const updated = await reopened.update(doc.id, 'Biology notes', { courseId: 'c' });
    assert.equal(updated.name, 'Biology notes');
    assert.deepEqual(updated.course, { courseId: 'c' });
    assert.equal(await reopened.delete(doc.id), true);
    assert.equal((await reopened.list()).length, 0);
  } finally {
    assert.equal(dirname(resolve(dir)), resolve(tmpdir()));
    assert.ok(basename(dir).startsWith('lumina-doc-test-'));
    await rm(dir, { recursive: true, force: true });
  }
});
