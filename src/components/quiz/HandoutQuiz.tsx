import { useEffect, useRef, useState } from 'react';
import type { Course, CourseLink } from '../../services/courses.ts';
import { listDocuments, uploadDocument, type StudyDocument } from '../../services/documentsApi.ts';
import { generateHandoutQuiz, startHandoutQuiz, type PublicQuiz } from '../../services/quizApi.ts';
import {
  parseHandoutQuestions, readQuestionBank, validHandoutQuestion, writeQuestionBank,
  type HandoutDifficulty, type HandoutQuestion, type HandoutType, type QuestionBankEntry,
} from '../../services/handoutBank.ts';
import { CoursePicker } from '../courses/CoursePicker.tsx';
import { Button } from '../ui/Button.tsx';

interface Props {
  courses: Course[];
  course: CourseLink | null;
  onCourseChange: (course: CourseLink | null) => void;
  initialDocument: string | null;
  onConsumeDocument: () => void;
  onStart: (quiz: PublicQuiz, documentId: string) => void;
}

export function HandoutQuiz({ courses, course, onCourseChange, initialDocument, onConsumeDocument, onStart }: Props) {
  const [docs, setDocs] = useState<StudyDocument[]>([]);
  const [documentId, setDocumentId] = useState(initialDocument ?? '');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState<HandoutDifficulty>('medium');
  const [type, setType] = useState<HandoutType>('mcq');
  const [topic, setTopic] = useState('');
  const [draft, setDraft] = useState<HandoutQuestion[]>([]);
  const [title, setTitle] = useState('');
  const [entries, setEntries] = useState<QuestionBankEntry[]>(readQuestionBank);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftCourse, setDraftCourse] = useState('');
  const [draftDocument, setDraftDocument] = useState('');
  const [draftDifficulty, setDraftDifficulty] = useState<HandoutDifficulty>('medium');
  const file = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const selected = docs.find((d) => d.id === documentId);
  const courseName = courses.find((c) => c.id === course?.courseId)?.name;

  useEffect(() => {
    mounted.current = true;
    void listDocuments().then((r) => { if (mounted.current) setDocs(r.documents); })
      .catch((e: unknown) => { if (mounted.current) setError(e instanceof Error ? e.message : 'Could not load documents.'); })
      .finally(() => { if (mounted.current) setLoading(false); });
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => { if (initialDocument) onConsumeDocument(); }, [initialDocument, onConsumeDocument]);

  async function run(action: () => Promise<void>) {
    setBusy(true); setError(''); setNotice('');
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : 'The request failed.'); }
    finally { setBusy(false); }
  }
  async function upload(selectedFile: File) {
    if (!course) { setError('Select a course before uploading a handout.'); return; }
    await run(async () => {
      setUploadProgress(0);
      try {
        const doc = await uploadDocument(selectedFile, course, setUploadProgress);
        setDocs((prev) => [doc, ...prev]); setDocumentId(doc.id);
        if (doc.status !== 'ready') throw new Error(doc.error ?? 'This document could not be processed.');
        setNotice('Handout uploaded and ready.');
      } finally { setUploadProgress(null); }
    });
  }
  async function generate() {
    if (!course || !selected || selected.status !== 'ready') { setError('Select a course and a readable handout first.'); return; }
    await run(async () => {
      const questions = await generateHandoutQuiz({ documentId, questionCount: count, difficulty, questionType: type, topic });
      setDraft(questions); setTitle(selected.name.replace(/\.[^.]+$/, '').slice(0, 110) + ' Quiz');
      setDraftCourse(course.courseId); setDraftDocument(documentId); setDraftDifficulty(difficulty); setEditingId(null);
    });
  }
  function updateQuestion(index: number, patch: Partial<HandoutQuestion>) {
    setDraft((prev) => prev.map((q, i) => i === index ? { ...q, ...patch } : q));
  }
  function validDraft() {
    if (!title.trim() || title.length > 120 || !draft.length || !draft.every(validHandoutQuestion)) {
      setError('Check the title, questions, options, answers and explanations before continuing.'); return false;
    }
    return true;
  }
  function save() {
    if (!validDraft()) return;
    const entry: QuestionBankEntry = { id: editingId ?? crypto.randomUUID(), courseId: draftCourse,
      documentId: draftDocument, title: title.trim(), createdAt: new Date().toISOString(),
      difficulty: draftDifficulty, questions: draft };
    const next = [entry, ...readQuestionBank().filter((e) => e.id !== entry.id)];
    try { writeQuestionBank(next); setEntries(next); setEditingId(entry.id); setError(''); setNotice('Saved to this course’s question bank.'); }
    catch { setError('Could not save the question bank to browser storage.'); }
  }
  function remove(entry: QuestionBankEntry) {
    if (!window.confirm('Delete this question bank entry?')) return;
    const next = readQuestionBank().filter((e) => e.id !== entry.id);
    try {
      writeQuestionBank(next); setEntries(next);
      if (editingId === entry.id) { setEditingId(null); setDraft([]); }
      setNotice('Question bank entry deleted.');
    } catch { setError('Could not update the question bank.'); }
  }
  function open(entry: QuestionBankEntry) {
    setDraft(entry.questions.map((q) => ({ ...q, options: [...q.options] })));
    setTitle(entry.title); setDraftCourse(entry.courseId); setDraftDocument(entry.documentId);
    setDraftDifficulty(entry.difficulty); setEditingId(entry.id); setError(''); setNotice('');
  }
  async function start() {
    if (!validDraft()) return;
    await run(async () => {
      const subject = courses.find((c) => c.id === draftCourse)?.name ?? 'Course handout';
      const quiz = await startHandoutQuiz(title.trim(), subject.slice(0, 80), draftDifficulty, parseHandoutQuestions(draft));
      onStart(quiz, draftDocument);
    });
  }

  return <div className="handout-quiz">
    <h3>Generate from Course Handout</h3>
    <p>Build a quiz from the actual text of a course document.</p>
    <fieldset disabled={busy || uploadProgress !== null}>
      <legend>1. Select a course</legend>
      <CoursePicker courses={courses} value={course} onChange={(next) => {
        onCourseChange(next); setError(''); setNotice('');
      }} />
      {!courses.length && <p>Create a course on the dashboard first.</p>}
    </fieldset>
    <fieldset disabled={!course || busy || uploadProgress !== null}>
      <legend>2. Upload or select a handout</legend>
      <label>Existing document
        <select className="input" value={documentId} onChange={(e) => setDocumentId(e.target.value)}>
          <option value="">Select a document</option>
          {docs.map((d) => <option key={d.id} value={d.id} disabled={d.status !== 'ready'}>
            {d.name} · {d.format.toUpperCase()} · {d.status}
          </option>)}
        </select>
      </label>
      {loading && <p role="status">Loading documents…</p>}
      {!loading && !docs.length && <p>No documents yet. Upload a handout to get started.</p>}
      {selected && <p>{selected.name} · {selected.format.toUpperCase()}
        {selected.error && ' · ' + selected.error}</p>}
      <div className="flash-actions">
        <input ref={file} type="file" accept=".pdf,.docx,.txt" hidden onChange={(e) => {
          const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f);
        }} />
        <Button variant="secondary" onClick={() => file.current?.click()}>{selected ? 'Upload replacement' : 'Upload handout'}</Button>
        {documentId && <Button variant="ghost" onClick={() => setDocumentId('')}>Remove selection</Button>}
      </div>
      <small>PDF, DOCX or TXT · up to 10 MB per file.</small>
      {uploadProgress !== null && <p role="status">{uploadProgress >= 100 ? 'Processing handout…' : 'Uploading ' + uploadProgress + '%'}</p>}
    </fieldset>
    <fieldset disabled={!course || busy || uploadProgress !== null}>
      <legend>3. Configure quiz</legend>
      <div className="handout-fields">
        <label>Questions<input className="input" type="number" min={1} max={15} value={count}
          onChange={(e) => setCount(Number(e.target.value))} /></label>
        <label>Difficulty<select className="input" value={difficulty} onChange={(e) => setDifficulty(e.target.value as HandoutDifficulty)}>
          <option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option><option value="mixed">Mixed</option>
        </select></label>
        <label>Question type<select className="input" value={type} onChange={(e) => setType(e.target.value as HandoutType)}>
          <option value="mcq">Multiple choice</option><option value="tf">True / False</option>
          <option value="short">Short answer</option><option value="mixed">Mixed</option>
        </select></label>
      </div>
      <label>Topic or chapter (optional)<input className="input" maxLength={160} value={topic}
        onChange={(e) => setTopic(e.target.value)} placeholder="Focus on a chapter or concept" /></label>
      <Button variant="primary" disabled={busy || !selected || selected.status !== 'ready' || !Number.isInteger(count) || count < 1 || count > 15}
        onClick={() => void generate()}>{busy ? 'Working…' : 'Generate questions'}</Button>
    </fieldset>
    {draft.length > 0 && <fieldset disabled={busy}>
      <legend>4. Review and edit questions</legend>
      <p>Course: {courses.find((c) => c.id === draftCourse)?.name ?? 'Deleted course'}. Check the wording and source excerpts before saving.</p>
      <label>Quiz title<input className="input" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      {draft.map((q, i) => <article className="handout-question" key={i}>
        <strong>Question {i + 1} · {q.type === 'mcq' ? 'Multiple choice' : q.type === 'tf' ? 'True / False' : 'Short answer'} · {q.difficulty}</strong>
        <label>Question<textarea className="textarea" rows={2} maxLength={500} value={q.prompt}
          onChange={(e) => updateQuestion(i, { prompt: e.target.value })} /></label>
        {q.type === 'mcq' && q.options.map((option, j) => <label key={j}>Option {j + 1}
          <input className="input" maxLength={260} value={option} onChange={(e) => {
            const options = q.options.map((o, k) => k === j ? e.target.value : o);
            updateQuestion(i, { options, answer: q.answer === option ? e.target.value : q.answer });
          }} /></label>)}
        {q.type === 'short' ? <label>Expected answer<input className="input" maxLength={500} value={q.answer}
          onChange={(e) => updateQuestion(i, { answer: e.target.value })} /></label> :
          <label>Correct answer<select className="input" value={q.answer} onChange={(e) => updateQuestion(i, { answer: e.target.value })}>
            {q.options.map((o, j) => <option key={j} value={o}>{o || 'Empty option'}</option>)}
          </select></label>}
        <label>Explanation<textarea className="textarea" rows={2} maxLength={1000} value={q.explanation}
          onChange={(e) => updateQuestion(i, { explanation: e.target.value })} /></label>
        <p>Handout excerpt: “{q.evidence}”</p>
        <Button variant="ghost" onClick={() => setDraft((prev) => prev.filter((_, j) => j !== i))}>Remove question</Button>
      </article>)}
      <div className="flash-actions">
        <Button variant="secondary" disabled={!draftCourse || !courses.some((c) => c.id === draftCourse)} onClick={save}>Save to question bank</Button>
        <Button variant="primary" disabled={!draftCourse || !courses.some((c) => c.id === draftCourse)} onClick={() => void start()}>Start quiz</Button>
        <Button variant="ghost" onClick={() => { setDraft([]); setEditingId(null); }}>Close review</Button>
      </div>
    </fieldset>}
    {course && <fieldset><legend>Course question bank</legend>
      <p>{courseName}</p>
      {entries.filter((e) => e.courseId === course.courseId).length === 0 && <p>No saved handout quizzes for this course yet.</p>}
      {entries.filter((e) => e.courseId === course.courseId).map((entry) => <div className="handout-question" key={entry.id}>
        <strong>{entry.title}</strong><p>{entry.questions.length} questions</p>
        <div className="flash-actions"><Button variant="secondary" disabled={busy} onClick={() => open(entry)}>Review / edit</Button>
          <Button variant="ghost" disabled={busy} onClick={() => remove(entry)}>Delete</Button></div>
      </div>)}
    </fieldset>}
    {error && <p role="alert" className="handout-error">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </div>;
}
