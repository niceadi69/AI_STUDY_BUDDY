import { Router, raw, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { DocumentStore, MAX_DOCUMENT_BYTES, type DocumentCourse } from './documents.js';

const courseSchema = z.object({ courseId: z.string().min(1).max(150), subjectId: z.string().max(150).optional() });
const detailsSchema = z.object({ name: z.string().trim().min(1).max(200), course: courseSchema.optional() });
export function documentRoutes(store: DocumentStore) {
  const router = Router();
  router.param('id', (_req, res, next, id) => {
    if (!z.string().uuid().safeParse(id).success) {
      res.status(400).json({ error: 'Invalid document ID.' });
      return;
    }

    next();
  });
  const wrap = (fn: (req: Request, res: Response) => Promise<void>) =>
    (req: Request, res: Response, next: NextFunction) => { void fn(req, res).catch(next); };
  router.get('/', wrap(async (_req, res) => { res.json({ documents: await store.list() }); }));
  router.post('/upload', raw({ type: 'application/octet-stream', limit: MAX_DOCUMENT_BYTES }),
    wrap(async (req, res) => {
      const name = typeof req.query.name === 'string' ? req.query.name : '';
      const course: DocumentCourse | undefined = typeof req.query.courseId === 'string'
        ? courseSchema.parse({ courseId: req.query.courseId, subjectId: req.query.subjectId }) : undefined;
      if (!Buffer.isBuffer(req.body)) { res.status(400).json({ error: 'Choose a document to upload.' }); return; }
      try { res.status(201).json({ document: await store.upload(name, req.body, course) }); }
      catch (error) { res.status(400).json({ error: error instanceof Error ? error.message : 'Upload failed.' }); }
    }));
  router.get('/:id/text', wrap(async (req, res) => {
    const result = await store.text(String(req.params.id));
    if (!result) { res.status(404).json({ error: 'Document text is unavailable.' }); return; }
    res.json(result);
  }));
  router.get('/:id/original', wrap(async (req, res) => {
    const result = await store.original(String(req.params.id));
    if (!result) { res.status(404).json({ error: 'Document not found.' }); return; }
    res.attachment(result.document.name).type('application/octet-stream').send(result.data);
  }));
  router.post('/:id/update', wrap(async (req, res) => {
    const parsed = detailsSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'Enter a document name and valid course.' }); return; }
    const document = await store.update(String(req.params.id), parsed.data.name, parsed.data.course);
    if (!document) { res.status(404).json({ error: 'Document not found.' }); return; }
    res.json({ document });
  }));
  router.post('/:id/delete', wrap(async (req, res) => {
    if (!await store.delete(String(req.params.id))) { res.status(404).json({ error: 'Document not found.' }); return; }
    res.json({ ok: true });
  }));
  return router;
}
