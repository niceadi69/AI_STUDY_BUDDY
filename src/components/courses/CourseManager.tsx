import { useState, type FormEvent } from 'react';
import {
  courseAnalytics, DEFAULT_COLOR, topicProgress, type Course, type CourseChange,
  type CourseLink, type Subject, type Topic,
} from '../../services/courses.ts';
import { formatStudyTime, type StudyProgress } from '../../services/studyProgress.ts';
import { flashStats, type FlashLibrary } from '../../services/flashcards.ts';
import { Badge } from '../ui/Badge.tsx';
import { Button } from '../ui/Button.tsx';
import { Card, CardHeader } from '../ui/Card.tsx';
import { Modal } from '../ui/Modal.tsx';
import { ProgressBar } from '../ui/ProgressBar.tsx';

type Editor =
  | { kind: 'course'; courseId?: string }
  | { kind: 'subject'; courseId: string; subjectId?: string }
  | { kind: 'topic'; courseId: string; subjectId: string; topicId?: string }
  | { kind: 'delete'; courseId: string; subjectId?: string; topicId?: string };

export function CourseManager({ courses, progress, flashcards, onChange, onStudy }: {
  courses: Course[]; progress: StudyProgress; onChange: (change: CourseChange) => void;
  flashcards: FlashLibrary;
  onStudy: (link: CourseLink) => void;
}) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const course = editor?.courseId ? courses.find((c) => c.id === editor.courseId) : undefined;
  const subject = editor && 'subjectId' in editor ? course?.subjects.find((s) => s.id === editor.subjectId) : undefined;
  const topic = editor && 'topicId' in editor ? subject?.topics.find((t) => t.id === editor.topicId) : undefined;
  const close = () => setEditor(null);
  const id = () => crypto.randomUUID();
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editor || editor.kind === 'delete') return;
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name') ?? '').trim();
    if (!name) return;
    const description = String(form.get('description') ?? '').trim();
    if (editor.kind === 'course') {
      onChange({ type: 'saveCourse', course: {
        id: course?.id ?? id(), name, description,
        color: String(form.get('color') || DEFAULT_COLOR),
        status: form.get('status') === 'completed' ? 'completed' : 'active', subjects: course?.subjects ?? [],
      } });
    } else if (editor.kind === 'subject' && course) {
      const next: Subject = { id: subject?.id ?? id(), name, description, topics: subject?.topics ?? [] };
      onChange({ type: 'saveSubject', courseId: course.id, subject: next });
    } else if (editor.kind === 'topic' && course && subject) {
      const next: Topic = { id: topic?.id ?? id(), name, material: description, completed: form.get('completed') === 'on' };
      onChange({ type: 'saveTopic', courseId: course.id, subjectId: subject.id, topic: next });
    }
    close();
  };
  const remove = () => {
    if (editor?.kind !== 'delete') return;
    if (editor.subjectId && editor.topicId) onChange({ type: 'deleteTopic', courseId: editor.courseId, subjectId: editor.subjectId, topicId: editor.topicId });
    else if (editor.subjectId) onChange({ type: 'deleteSubject', courseId: editor.courseId, subjectId: editor.subjectId });
    else onChange({ type: 'deleteCourse', courseId: editor.courseId });
    close();
  };
  const title = editor?.kind === 'delete' ? 'Confirm deletion' :
    editor?.kind === 'course' ? (course ? 'Edit course' : 'Create course') :
    editor?.kind === 'subject' ? (subject ? 'Edit subject' : 'Add subject') : topic ? 'Edit topic' : 'Add topic';
  return (
    <Card style={{ padding: 22 }} className="animate-slide-up stagger-4">
      <CardHeader title="Courses and Subjects" subtitle="Organize topics and review course activity"
        action={<Button variant="primary" size="sm" onClick={() => setEditor({ kind: 'course' })}>Add course</Button>} />
      {courses.length === 0 && <p className="course-empty">Create a course to organize your subjects and study activity.</p>}
      <div className="course-list">
        {courses.map((c) => {
          const stats = courseAnalytics(progress, c.id);
          const flash = flashStats(flashcards, undefined, { courseId: c.id });
          const percent = topicProgress(c.subjects);
          return (
            <details className="course-card" key={c.id}>
              <summary>
                <span className="course-color" style={{ background: c.color }} />
                <strong>{c.name}</strong>
                <Badge variant={c.status === 'completed' ? 'success' : 'neutral'}>{c.status}</Badge>
              </summary>
              <p className="course-description">{c.description || 'No description'}</p>
              <div className="course-progress"><span>Topic progress</span><strong>{percent}%</strong></div>
              <ProgressBar value={percent} color={c.color} height={6} />
              <div className="course-metrics">
                <span>{formatStudyTime(stats.minutes)} studied</span>
                <span>{stats.quizzes} quizzes</span>
                <span>Average {stats.average === null ? '—' : stats.average + '%'}</span>
                <span>{stats.summaries} summaries</span>
                <span>{flash.total} flashcards · {flash.reviewed} reviewed</span>
              </div>
              <div className="course-actions">
                <Button size="sm" variant="secondary" onClick={() => setEditor({ kind: 'course', courseId: c.id })}>Edit</Button>
                <Button size="sm" variant="ghost" onClick={() => onChange({ type: 'saveCourse', course: {
                  ...c, status: c.status === 'active' ? 'completed' : 'active',
                } })}>{c.status === 'active' ? 'Mark completed' : 'Mark active'}</Button>
                <Button size="sm" variant="ghost" onClick={() => onStudy({ courseId: c.id })}>Study</Button>
                <Button size="sm" variant="danger" onClick={() => setEditor({ kind: 'delete', courseId: c.id })}>Delete</Button>
              </div>
              <div className="course-progress"><strong>Subjects</strong>
                <Button size="sm" variant="secondary" onClick={() => setEditor({ kind: 'subject', courseId: c.id })}>Add subject</Button>
              </div>
              {!c.subjects.length && <p className="course-empty">No subjects yet.</p>}
              {c.subjects.map((s) => {
                const subjectStats = courseAnalytics(progress, c.id, s.id);
                const subjectFlash = flashStats(flashcards, undefined, { courseId: c.id, subjectId: s.id });
                return (
                  <div className="subject-card" key={s.id}>
                    <div className="course-progress"><strong>{s.name}</strong><span>{topicProgress([s])}%</span></div>
                    {s.description && <p className="course-description">{s.description}</p>}
                    <ProgressBar value={topicProgress([s])} color={c.color} height={5} />
                    <div className="course-metrics">{formatStudyTime(subjectStats.minutes)} · {subjectStats.quizzes} quizzes · {subjectStats.summaries} summaries
                      {subjectStats.average !== null && ' · ' + subjectStats.average + '% average'}</div>
                    <div className="course-metrics">{subjectFlash.total} flashcards · {subjectFlash.reviewed} reviewed</div>
                    <div className="course-actions">
                      <Button size="sm" variant="ghost" onClick={() => onStudy({ courseId: c.id, subjectId: s.id })}>Study</Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditor({ kind: 'subject', courseId: c.id, subjectId: s.id })}>Edit subject</Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditor({ kind: 'delete', courseId: c.id, subjectId: s.id })}>Delete subject</Button>
                      <Button size="sm" variant="secondary" onClick={() => setEditor({ kind: 'topic', courseId: c.id, subjectId: s.id })}>Add topic</Button>
                    </div>
                    {s.topics.map((t) => (
                      <div className="topic-row" key={t.id}>
                        <label><input type="checkbox" checked={t.completed} onChange={(e) => onChange({
                          type: 'saveTopic', courseId: c.id, subjectId: s.id, topic: { ...t, completed: e.target.checked },
                        })} /> {t.name}</label>
                        {t.material && <p className="course-description">{t.material}</p>}
                        <div className="course-actions">
                          <Button size="sm" variant="ghost" onClick={() => setEditor({ kind: 'topic', courseId: c.id, subjectId: s.id, topicId: t.id })}>Edit topic</Button>
                          <Button size="sm" variant="ghost" onClick={() => setEditor({ kind: 'delete', courseId: c.id, subjectId: s.id, topicId: t.id })}>Delete topic</Button>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
              <strong>Recent course activity</strong>
              {stats.activity.length === 0 ? <p className="course-empty">No linked activity yet.</p> :
                <ul className="course-activity">{stats.activity.slice(0, 5).map((a) =>
                  <li key={a.id}>{a.title} · {new Date(a.at).toLocaleDateString()}</li>)}</ul>}
            </details>
          );
        })}
      </div>
      <Modal open={!!editor} title={title} onClose={close}>
        {editor?.kind === 'delete' ? <>
          <p>Delete this {editor.topicId ? 'topic' : editor.subjectId ? 'subject and its topics' : 'course and its subjects'}? Study history will be kept.</p>
          <div className="course-actions"><Button variant="secondary" onClick={close}>Cancel</Button>
            <Button variant="danger" onClick={remove}>Confirm delete</Button></div>
        </> : editor && <form key={JSON.stringify(editor)} className="course-form" onSubmit={save}>
          <label>Name<input className="input" name="name" required maxLength={120}
            defaultValue={editor.kind === 'course' ? course?.name : editor.kind === 'subject' ? subject?.name : topic?.name} /></label>
          <label>{editor.kind === 'topic' ? 'Study material or notes' : 'Description'}
            <textarea className="textarea" name="description" rows={3}
              defaultValue={editor.kind === 'course' ? course?.description : editor.kind === 'subject' ? subject?.description : topic?.material} />
          </label>
          {editor.kind === 'course' && <>
            <label className="course-color-field">Course color
              <input className="course-color-input" type="color" name="color" defaultValue={course?.color ?? DEFAULT_COLOR} />
            </label>
            <label>Status<select className="input" name="status" defaultValue={course?.status ?? 'active'}>
              <option value="active">Active</option><option value="completed">Completed</option>
            </select></label>
          </>}
          {editor.kind === 'topic' && <label><input type="checkbox" name="completed" defaultChecked={topic?.completed ?? false} /> Completed</label>}
          <div className="course-actions"><Button type="button" variant="secondary" onClick={close}>Cancel</Button>
            <Button type="submit" variant="primary">{editor.kind === 'course' && !course ? 'Create course' : 'Save'}</Button></div>
        </form>}
      </Modal>
    </Card>
  );
}
