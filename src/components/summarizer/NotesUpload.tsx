import { useEffect, useRef, useState } from 'react';
import type { CourseLink } from '../../services/courses.ts';
import { documentText, MAX_DOCUMENT_BYTES, uploadDocument } from '../../services/documentsApi.ts';
import { MAX_UPLOADED_NOTES_CHARS } from '../../services/notesChunks.ts';
import { Button } from '../ui/Button.tsx';
import { UploadIcon } from '../ui/Icons.tsx';
import { ProgressBar } from '../ui/ProgressBar.tsx';

export interface NotesSelection {
  name: string;
  format: string;
  status: 'uploading' | 'processing' | 'ready' | 'error';
  progress: number;
  text?: string;
  documentId?: string;
  error?: string;
}

export function NotesUpload({ selection, onChange, course, disabled }: {
  selection: NotesSelection | null;
  onChange: (selection: NotesSelection | null) => void;
  course: CourseLink | null;
  disabled: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const [dragging, setDragging] = useState(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const busy = selection?.status === 'uploading' || selection?.status === 'processing';

  async function upload(file: File) {
    if (disabled || busy) return;
    const format = file.name.split('.').pop()?.toUpperCase() ?? '';
    const base = { name: file.name, format, progress: 0 };
    const fail = (error: string) => { if (mounted.current) onChange({ ...base, status: 'error', error }); };
    if (!/\.(pdf|docx|txt)$/i.test(file.name)) { fail('Choose a PDF, DOCX or TXT file.'); return; }
    if (!file.size) { fail('This file is empty. Choose another file.'); return; }
    if (file.size > MAX_DOCUMENT_BYTES) { fail('Files must be 10 MB or smaller.'); return; }
    onChange({ ...base, status: 'uploading' });
    try {
      const doc = await uploadDocument(file, course, (progress) => {
        if (mounted.current) onChange({ ...base, progress, status: progress >= 100 ? 'processing' : 'uploading' });
      });
      if (!mounted.current) return;
      if (doc.status !== 'ready') throw new Error(doc.error ?? 'The document could not be read.');
      onChange({ ...base, progress: 100, status: 'processing' });
      const result = await documentText(doc.id);
      if (!result.text.trim()) throw new Error('No readable text was found in this file.');
      if (result.text.length > MAX_UPLOADED_NOTES_CHARS || doc.truncated) {
        throw new Error('This file contains too much text to summarize. Split it into files of at most 120,000 characters.');
      }
      if (mounted.current) onChange({ ...base, progress: 100, status: 'ready', text: result.text, documentId: doc.id });
    } catch (error) { fail(error instanceof Error ? error.message : 'Could not process the file. Please try again.'); }
  }

  return <div className="notes-upload">
    <div className="document-drop" data-dragging={dragging} onDragOver={(e) => {
      e.preventDefault(); if (!disabled && !busy) setDragging(true);
    }} onDragLeave={() => setDragging(false)} onDrop={(e) => {
      e.preventDefault(); setDragging(false);
      const file = e.dataTransfer.files[0]; if (file) void upload(file);
    }}>
      <UploadIcon size={22} />
      <strong>Drop lecture notes here</strong>
      <p>PDF, DOCX or TXT · up to 10 MB</p>
      <input ref={input} type="file" accept=".pdf,.docx,.txt" hidden onChange={(e) => {
        const file = e.target.files?.[0]; e.target.value = ''; if (file) void upload(file);
      }} />
      <Button variant="secondary" disabled={disabled || busy} onClick={() => input.current?.click()}>
        {selection ? 'Replace file' : 'Choose file'}
      </Button>
    </div>
    {selection && <div className="notes-upload-status" aria-live="polite">
      <strong>{selection.name} · {selection.format}</strong>
      <span>{selection.status === 'uploading' ? 'Uploading ' + selection.progress + '%' :
        selection.status === 'processing' ? 'Processing document…' :
        selection.status === 'ready' ? 'Ready to summarize' : 'Upload failed'}</span>
      {busy && <ProgressBar value={selection.progress} />}
      {selection.error && <p role="alert" className="handout-error">{selection.error}</p>}
      <Button variant="ghost" size="sm" disabled={disabled || busy} onClick={() => onChange(null)}>Remove selection</Button>
    </div>}
    <small>Uploaded files are also available in Documents. Removing the selection keeps the stored file.</small>
  </div>;
}
