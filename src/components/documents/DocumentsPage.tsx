import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Course, CourseLink } from '../../services/courses.ts';
import {
  deleteDocument, documentDownloadUrl, documentText, listDocuments, updateDocument, uploadDocument, type StudyDocument,
} from '../../services/documentsApi.ts';
import { generateFlashcards, type GeneratedCard } from '../../services/flashcardApi.ts';
import { CoursePicker } from '../courses/CoursePicker.tsx';
import { Button } from '../ui/Button.tsx';
import { Modal } from '../ui/Modal.tsx';
import { ProgressBar } from '../ui/ProgressBar.tsx';

export type DocumentAction = 'chat' | 'summary' | 'quiz';
export function DocumentsPage({ courses, onUse, onCards }: {
  courses: Course[];
  onUse: (action: DocumentAction, doc: StudyDocument, text: string) => void;
  onCards: (doc: StudyDocument, cards: GeneratedCard[]) => void;
}) {
  const [docs, setDocs] = useState<StudyDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [course, setCourse] = useState<CourseLink | null>(null);
  const [uploading, setUploading] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [editing, setEditing] = useState<StudyDocument | null>(null);
  const [editName, setEditName] = useState('');
  const [editCourse, setEditCourse] = useState<CourseLink | null>(null);
  const [deleting, setDeleting] = useState<StudyDocument | null>(null);
  const [preview, setPreview] = useState<{ doc: StudyDocument; text: string } | null>(null);
  const [cardDoc, setCardDoc] = useState<StudyDocument | null>(null);
  const [cards, setCards] = useState<GeneratedCard[]>([]);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    void listDocuments().then((r) => { if (mounted.current) setDocs(r.documents); })
      .catch((e: unknown) => { if (mounted.current) setError(e instanceof Error ? e.message : 'Could not load documents.'); })
      .finally(() => { if (mounted.current) setLoading(false); });
    return () => { mounted.current = false; };
  }, []);
  async function upload(files: FileList | File[]) {
    if (uploading !== null) return;
    setError(''); setUploading(0);
    try {
      for (const file of Array.from(files)) {
        setUploading(0);
        const doc = await uploadDocument(file, course, (n) => { if (mounted.current) setUploading(n); });
        if (mounted.current) setDocs((prev) => [doc, ...prev]);
      }
    } catch (e) { if (mounted.current) setError(e instanceof Error ? e.message : 'Upload failed.'); }
    finally { if (mounted.current) setUploading(null); }
  }
  async function run(action: () => Promise<void>) {
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : 'The request failed.'); }
    finally { setBusy(false); }
  }
  function handleDocument(doc: StudyDocument, action: DocumentAction | 'view' | 'cards') {
    if (action === 'chat') { onUse(action, doc, ''); return; }
    if (action === 'quiz') { onUse(action, doc, ''); return; }
    void run(async () => {
      const result = await documentText(doc.id);
      if (action === 'view') setPreview({ doc, text: result.text });
      else if (action === 'cards') {
        setCardDoc(doc); setCards([]);
        const generated = await generateFlashcards(result.text.slice(0, 24000), 5);
        setCards(generated);
      } else onUse(action, doc, result.text.slice(0, 24000));
    });
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editing || !editName.trim()) return;
    await run(async () => {
      const { document } = await updateDocument(editing.id, editName, editCourse ?? undefined);
      setDocs((prev) => prev.map((d) => d.id === document.id ? document : d)); setEditing(null);
    });
  }
  const filtered = docs.filter((d) => d.name.toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="flash-page">
    <div className="flash-heading"><div><h2>Document library</h2><p>Upload study materials for your AI tools.</p></div></div>
    <p>Summaries and flashcards use the first 24,000 extracted characters. Handout quizzes can use excerpts across the document.</p>
    <div className="card flash-panel">
      <CoursePicker courses={courses} value={course} onChange={setCourse} />
      <div className="document-drop" onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)} onDrop={(e) => {
          e.preventDefault(); setDragging(false); void upload(e.dataTransfer.files);
        }} data-dragging={dragging}>
        <strong>Drop PDF, DOCX or TXT files here</strong><p>Up to 10 MB per file</p>
        <input ref={input} type="file" accept=".pdf,.docx,.txt" multiple hidden onChange={(e) => {
          if (e.target.files) void upload(e.target.files); e.target.value = '';
        }} />
        <Button disabled={uploading !== null} onClick={() => input.current?.click()}>Choose files</Button>
      </div>
      {uploading !== null && <><p role="status">{uploading >= 100 ? 'Processing document…' : 'Uploading ' + uploading + '%'}</p>
        <ProgressBar value={uploading} /></>}
    </div>
    {error && <p role="alert">{error}</p>}
    <label>Search documents<input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Document name" /></label>
    {loading && <p role="status">Loading documents…</p>}
    {!loading && !filtered.length && <p className="flash-empty">{search ? 'No matching documents.' : 'No documents uploaded yet.'}</p>}
    {filtered.map((doc) => <article className="card flash-panel" key={doc.id}>
      <h3>{doc.name}</h3>
      <p>{doc.format.toUpperCase()} · {(doc.size / 1024).toFixed(1)} KB · {doc.status} · {new Date(doc.uploadedAt).toLocaleDateString()}</p>
      {doc.course && <p>{courses.find((c) => c.id === doc.course?.courseId)?.name ?? 'Course'}
        {doc.course.subjectId && ' · ' + (courses.find((c) => c.id === doc.course?.courseId)?.subjects.find((s) => s.id === doc.course?.subjectId)?.name ?? 'Subject')}</p>}
      {doc.error && <p role="alert">{doc.error}</p>}
      {doc.truncated && <p>Extracted text was limited to 2 million characters.</p>}
      <div className="flash-actions">
        <a className="btn btn-secondary btn-sm" href={documentDownloadUrl(doc.id)} download>Download original</a>
        {doc.status === 'ready' && <>
          <Button size="sm" disabled={busy} onClick={() => handleDocument(doc, 'view')}>View text</Button>
          <Button size="sm" disabled={busy} onClick={() => handleDocument(doc, 'chat')}>Ask AI</Button>
          <Button size="sm" disabled={busy} onClick={() => handleDocument(doc, 'summary')}>Summarize</Button>
          <Button size="sm" disabled={busy} onClick={() => handleDocument(doc, 'quiz')}>Create quiz</Button>
          <Button size="sm" disabled={busy} onClick={() => handleDocument(doc, 'cards')}>Generate flashcards</Button>
        </>}
        <Button size="sm" onClick={() => { setEditing(doc); setEditName(doc.name); setEditCourse(doc.course ?? null); }}>Rename / link</Button>
        <Button size="sm" variant="danger" onClick={() => setDeleting(doc)}>Delete</Button>
      </div>
    </article>)}
    <Modal open={!!editing} title="Document details" onClose={() => setEditing(null)}>
      <form className="flash-form" onSubmit={save}>
        <label>Name<input className="input" required maxLength={200} value={editName} onChange={(e) => setEditName(e.target.value)} /></label>
        <CoursePicker courses={courses} value={editCourse} onChange={setEditCourse} />
        <Button type="submit" variant="primary" disabled={busy}>Save</Button>
      </form>
    </Modal>
    <Modal open={!!deleting} title="Delete document?" onClose={() => setDeleting(null)}>
      <p>This removes the stored document and its extracted text.</p>
      <div className="flash-actions"><Button variant="danger" disabled={busy} onClick={() => void run(async () => {
        if (!deleting) return;
        await deleteDocument(deleting.id); setDocs((prev) => prev.filter((d) => d.id !== deleting.id)); setDeleting(null);
      })}>Delete</Button><Button onClick={() => setDeleting(null)}>Cancel</Button></div>
    </Modal>
    <Modal open={!!preview} title={preview?.doc.name ?? 'Document'} subtitle="Extracted text" onClose={() => setPreview(null)}>
      <pre className="document-preview">{preview?.text}</pre>
    </Modal>
    <Modal open={!!cardDoc} title="Review generated flashcards" onClose={() => { if (!busy) setCardDoc(null); }}>
      <div className="flash-form">
        {busy && <p role="status">Generating flashcards…</p>}
        {error && <p role="alert">{error}</p>}
        {cards.map((c, i) => <div className="flash-form" key={i}>
          <label>Question<input className="input" value={c.front} onChange={(e) => setCards((prev) => prev.map((x, n) => n === i ? { ...x, front: e.target.value } : x))} /></label>
          <label>Answer<textarea className="input" value={c.back} onChange={(e) => setCards((prev) => prev.map((x, n) => n === i ? { ...x, back: e.target.value } : x))} /></label>
          <Button size="sm" onClick={() => setCards((prev) => prev.filter((_, n) => n !== i))}>Remove</Button>
        </div>)}
        <Button variant="primary" disabled={!cardDoc || !cards.length || cards.some((c) => !c.front.trim() || !c.back.trim())}
          onClick={() => { if (cardDoc) onCards(cardDoc, cards); setCardDoc(null); setCards([]); }}>Save as new deck</Button>
        {cardDoc && !busy && !cards.length && <Button onClick={() => handleDocument(cardDoc, 'cards')}>Retry generation</Button>}
      </div>
    </Modal>
  </section>;
}

