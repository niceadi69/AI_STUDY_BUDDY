import type { CourseLink } from './courses.ts';

const BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') ?? '';
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export interface StudyDocument {
  id: string; name: string; format: 'pdf' | 'docx' | 'txt'; size: number; uploadedAt: string;
  status: 'processing' | 'ready' | 'error'; error?: string; course?: CourseLink; characters?: number; truncated?: boolean;
}
async function request<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(BASE + '/api/documents' + path, body === undefined ? undefined : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
  } catch { throw new Error('Cannot reach the document server. Please try again.'); }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error ?? 'The document request failed.');
  return data as T;
}
export const listDocuments = () => request<{ documents: StudyDocument[] }>('');
export const documentText = (id: string) => request<{ document: StudyDocument; text: string }>('/' + encodeURIComponent(id) + '/text');
export const documentDownloadUrl = (id: string) => BASE + '/api/documents/' + encodeURIComponent(id) + '/original';
export const updateDocument = (id: string, name: string, course?: CourseLink) =>
  request<{ document: StudyDocument }>('/' + encodeURIComponent(id) + '/update', { name, course });
export const deleteDocument = (id: string) => request<{ ok: boolean }>('/' + encodeURIComponent(id) + '/delete', {});
export function uploadDocument(file: File, course: CourseLink | null, progress: (n: number) => void): Promise<StudyDocument> {
  if (!/\.(pdf|docx|txt)$/i.test(file.name) || !file.size || file.size > MAX_DOCUMENT_BYTES) {
    return Promise.reject(new Error('Choose a PDF, DOCX or TXT file between 1 byte and 10 MB.'));
  }
  return new Promise((resolve, reject) => {
    const params = new URLSearchParams({ name: file.name });
    if (course) { params.set('courseId', course.courseId); if (course.subjectId) params.set('subjectId', course.subjectId); }
    const xhr = new XMLHttpRequest();
    xhr.open('POST', BASE + '/api/documents/upload?' + params.toString());
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) progress(Math.round(e.loaded / e.total * 100)); };
    xhr.onerror = () => reject(new Error('Upload failed. Check the study server and retry.'));
    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText);
        if (xhr.status < 200 || xhr.status >= 300 || !body.document) throw new Error(body.error ?? 'Upload failed.');
        resolve(body.document as StudyDocument);
      } catch (error) { reject(error instanceof Error ? error : new Error('Upload failed.')); }
    };
    xhr.send(file);
  });
}
