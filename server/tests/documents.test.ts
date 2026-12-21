
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
    DocumentStore,
    MAX_DOCUMENT_BYTES,
    documentFormat,
    extractDocumentText,
    validateDocumentContent,
} from '../src/documents.js';

test('recognizes supported document formats', () => {
    assert.equal(documentFormat('notes.pdf'), 'pdf');
    assert.equal(documentFormat('notes.DOCX'), 'docx');
    assert.equal(documentFormat('notes.txt'), 'txt');
    assert.equal(documentFormat('notes.exe'), null);
    assert.equal(documentFormat('notes'), null);
});

test('rejects empty documents', async () => {
    await assert.rejects(
        extractDocumentText(Buffer.alloc(0), 'txt'),
        /empty/i
    );
});

test('rejects invalid UTF-8 text documents', async () => {
    await assert.rejects(
        extractDocumentText(Buffer.from([0xff, 0xfe]), 'txt')
    );
});

test('extracts text from valid TXT documents', async () => {
    const text = await extractDocumentText(
        Buffer.from('Hello Study Buddy!', 'utf8'),
        'txt'
    );

    assert.equal(text, 'Hello Study Buddy!');
});

test('rejects unsupported file extensions', async () => {
    const root = await mkdtemp(join(tmpdir(), 'study-buddy-'));

    try {
        const store = new DocumentStore(root);

        await assert.rejects(
            store.upload('notes.exe', Buffer.from('test')),
            /PDF, DOCX or TXT/i
        );
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test('rejects oversized documents', async () => {
    const root = await mkdtemp(join(tmpdir(), 'study-buddy-'));

    try {
        const store = new DocumentStore(root);
        const oversized = Buffer.alloc(MAX_DOCUMENT_BYTES + 1);

        await assert.rejects(
            store.upload('large.txt', oversized),
            /10 MB/i
        );
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test('stores and retrieves a valid TXT document', async () => {
    const root = await mkdtemp(join(tmpdir(), 'study-buddy-'));

    try {
        const store = new DocumentStore(root);
        const content = 'This is my first document test.';

        const uploaded = await store.upload(
            'study-notes.txt',
            Buffer.from(content)
        );

        assert.equal(uploaded.status, 'ready');
        assert.equal(uploaded.format, 'txt');

        const result = await store.text(uploaded.id);

        assert.ok(result);
        assert.equal(result.text, content);

        const original = await store.original(uploaded.id);

        assert.ok(original);
        assert.equal(original.data.toString(), content);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test('updates and deletes a stored document', async () => {
    const root = await mkdtemp(join(tmpdir(), 'study-buddy-'));

    try {
        const store = new DocumentStore(root);

        const uploaded = await store.upload(
            'notes.txt',
            Buffer.from('Test document')
        );

        const updated = await store.update(
            uploaded.id,
            'Updated notes'
        );

        assert.ok(updated);
        assert.equal(updated.name, 'Updated notes');

        const deleted = await store.delete(uploaded.id);

        assert.equal(deleted, true);
        assert.equal(await store.text(uploaded.id), null);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('prevents updating a document while it is processing', async () => {
    const root = await mkdtemp(join(tmpdir(), 'study-buddy-'));

    try {
        const store = new DocumentStore(root);

        const uploaded = await store.upload(
            'notes.txt',
            Buffer.from('Test document')
        );

        // Simulate the document currently being processed.
        const processing = (store as unknown as {
            processing: Set<string>;
        }).processing;

        processing.add(uploaded.id);

        await assert.rejects(
            store.update(uploaded.id, 'Updated notes'),
            /still processing/i
        );

        processing.delete(uploaded.id);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('prevents deleting a document while it is processing', async () => {
    const root = await mkdtemp(join(tmpdir(), 'study-buddy-'));

    try {
        const store = new DocumentStore(root);

        const uploaded = await store.upload(
            'notes.txt',
            Buffer.from('Test document')
        );

        // Simulate the document currently being processed.
        const processing = (store as unknown as {
            processing: Set<string>;
        }).processing;

        processing.add(uploaded.id);

        await assert.rejects(
            store.delete(uploaded.id),
            /still processing/i
        );

        // Confirm the document still exists.
        assert.ok(await store.original(uploaded.id));

        processing.delete(uploaded.id);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test('rejects a TXT file disguised as a PDF', async () => {
    const root = await mkdtemp(join(tmpdir(), 'study-buddy-'));
    try {
        const store = new DocumentStore(root);
        await assert.rejects(
            store.upload('fake.pdf', Buffer.from('This is actually a text file.')),
            /contents do not match/
        );
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test('rejects a TXT file disguised as a DOCX', async () => {
    const root = await mkdtemp(join(tmpdir(), 'study-buddy-'));
    try {
        const store = new DocumentStore(root);
        await assert.rejects(
            store.upload('fake.docx', Buffer.from('This is actually a text file.')),
            /contents do not match/
        );
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});

test('validates PDF signatures', () => {
    assert.equal(
        validateDocumentContent(Buffer.from('%PDF-1.7'), 'pdf'),
        true
    );

    assert.equal(
        validateDocumentContent(Buffer.from('Not a PDF'), 'pdf'),
        false
    );
});

test('validates DOCX ZIP signatures', () => {
    assert.equal(
        validateDocumentContent(Buffer.from([0x50, 0x4b, 0x03, 0x04]), 'docx'),
        true
    );

    assert.equal(
        validateDocumentContent(Buffer.from('Not a DOCX'), 'docx'),
        false
    );
});

test('validates UTF-8 TXT contents', () => {
    assert.equal(
        validateDocumentContent(Buffer.from('Hello world'), 'txt'),
        true
    );

    assert.equal(
        validateDocumentContent(Buffer.from([0xff, 0xfe]), 'txt'),
        false
    );
});

test('rejects malformed DOCX archives', async () => {
    const root = await mkdtemp(join(tmpdir(), 'study-buddy-'));
    try {
        const store = new DocumentStore(root);
        const fakeDocx = Buffer.concat([
            Buffer.from([0x50, 0x4b, 0x03, 0x04]),
            Buffer.from('not a real ZIP archive'),
        ]);

        const uploaded = await store.upload('fake.docx', fakeDocx);
        assert.equal(uploaded.status, 'error');
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('rejects malformed PDF files', async () => {
    const root = await mkdtemp(join(tmpdir(), 'study-buddy-'));
    try {
        const store = new DocumentStore(root);
        const fakePdf = Buffer.from('%PDF-1.7\nThis is not a real PDF.');

        const uploaded = await store.upload('fake.pdf', fakePdf);
        assert.equal(uploaded.status, 'error');
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('serializes simultaneous updates to the same document', async () => {
    const root = await mkdtemp(join(tmpdir(), 'study-buddy-'));

    try {
        const store = new DocumentStore(root);

        const uploaded = await store.upload(
            'notes.txt',
            Buffer.from('Test document')
        );

        const [first, second] = await Promise.all([
            store.update(uploaded.id, 'First update'),
            store.update(uploaded.id, 'Second update')
        ]);

        assert.ok(first);
        assert.ok(second);

        const result = await store.list();
        const document = result.find((d) => d.id === uploaded.id);

        assert.ok(document);
        assert.equal(document.name, 'Second update');
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
test('makes simultaneous operations wait for the same document lock', async () => {
    const root = await mkdtemp(join(tmpdir(), 'study-buddy-'));

    try {
        const store = new DocumentStore(root);

        const lock = (store as unknown as {
            withLock<T>(id: string, operation: () => Promise<T>): Promise<T>;
        }).withLock.bind(store);

        let releaseFirst!: () => void;
        const gate = new Promise<void>((resolve) => {
            releaseFirst = resolve;
        });

        let secondStarted = false;

        const first = lock('document-1', async () => {
            await gate;
            return 'first';
        });

        const second = lock('document-1', async () => {
            secondStarted = true;
            return 'second';
        });

        assert.equal(secondStarted, false);

        releaseFirst();

        const results = await Promise.all([first, second]);

        assert.deepEqual(results, ['first', 'second']);
        assert.equal(secondStarted, true);
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});