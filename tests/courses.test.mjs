import test from 'node:test';
import assert from 'node:assert/strict';
import { changeCourses, courseAnalytics, parseCourses, topicProgress, validLink } from '../src/services/courses.ts';
import { emptyProgress, parseProgress } from '../src/services/studyProgress.ts';

const course = { id: 'c', name: 'Biology', description: 'Cells', color: '#123456', status: 'active', subjects: [] };
const subject = { id: 's', name: 'Cells', description: '', topics: [] };
const topic = { id: 't', name: 'Mitosis', material: 'Lecture 1', completed: false };

test('course, subject and topic CRUD preserves unrelated records', () => {
  let lib = parseCourses(null, []);
  lib = changeCourses(lib, { type: 'saveCourse', course });
  lib = changeCourses(lib, { type: 'saveSubject', courseId: 'c', subject });
  lib = changeCourses(lib, { type: 'saveTopic', courseId: 'c', subjectId: 's', topic });
  lib = changeCourses(lib, { type: 'saveTopic', courseId: 'c', subjectId: 's', topic: { ...topic, completed: true } });
  assert.equal(topicProgress(lib.courses[0].subjects), 100);
  lib = changeCourses(lib, { type: 'saveSubject', courseId: 'c', subject: { ...lib.courses[0].subjects[0], name: 'Cell biology' } });
  lib = changeCourses(lib, { type: 'saveCourse', course: { ...lib.courses[0], name: 'Biology II', status: 'completed' } });
  assert.equal(lib.courses[0].subjects[0].name, 'Cell biology');
  assert.equal(lib.courses[0].status, 'completed');
  assert.deepEqual(parseCourses(JSON.stringify(lib), []), lib);
  lib = changeCourses(lib, { type: 'deleteTopic', courseId: 'c', subjectId: 's', topicId: 't' });
  assert.equal(lib.courses[0].subjects[0].topics.length, 0);
  lib = changeCourses(lib, { type: 'deleteSubject', courseId: 'c', subjectId: 's' });
  assert.equal(lib.courses[0].subjects.length, 0);
  lib = changeCourses(lib, { type: 'deleteCourse', courseId: 'c' });
  assert.equal(lib.courses.length, 0);
});

test('legacy import, malformed storage and invalid links', () => {
  const lib = parseCourses(null, [{ id: 'old', name: 'Physics', code: 'PHY', color: '#123456', nextTopic: 'Motion' }]);
  assert.equal(lib.courses[0].subjects[0].name, 'Motion');
  assert.equal(parseCourses('{bad', []).courses.length, 0);
  assert.equal(parseCourses('{"version":99}', []).courses.length, 0);
  assert.deepEqual(validLink({ courseId: 'old', subjectId: 'missing' }, lib.courses), { courseId: 'old' });
  assert.equal(validLink({ courseId: 'missing' }, lib.courses), null);
});

test('course analytics use only attributed sessions and completed activities', () => {
  const p = emptyProgress();
  p.sessions = [
    { id: '1', mode: 'chat', endedAt: 10, meaningful: true, course: { courseId: 'c', subjectId: 's' },
      days: [{ date: '2026-05-04', milliseconds: 60000 }] },
    { id: '2', mode: 'quiz', endedAt: 20, meaningful: true, course: { courseId: 'other' },
      days: [{ date: '2026-05-04', milliseconds: 120000 }] },
  ];
  p.activity = [
    { id: 'q1', type: 'quiz', title: 'Quiz', at: 11, course: { courseId: 'c', subjectId: 's' }, score: 80 },
    { id: 'q2', type: 'quiz', title: 'Quiz', at: 12, course: { courseId: 'c' }, score: 100 },
    { id: 's1', type: 'summarizer', title: 'Summary', at: 13, course: { courseId: 'c' } },
  ];
  const restored = parseProgress(JSON.stringify(p));
  const stats = courseAnalytics(restored, 'c');
  assert.equal(stats.minutes, 1);
  assert.equal(stats.quizzes, 2);
  assert.equal(stats.average, 90);
  assert.equal(stats.summaries, 1);
  assert.equal(courseAnalytics(restored, 'c', 's').average, 80);
  assert.equal(courseAnalytics(restored, 'missing').average, null);
});
