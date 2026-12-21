import type { Course, CourseLink } from '../../services/courses.ts';
import { validLink } from '../../services/courses.ts';

export function CoursePicker({ courses, value, onChange }: {
  courses: Course[]; value: CourseLink | null; onChange: (link: CourseLink | null) => void;
}) {
  const link = validLink(value, courses);
  const course = courses.find((c) => c.id === link?.courseId);
  return (
    <div className="course-picker">
      <label>Course
        <select className="input" value={link?.courseId ?? ''} onChange={(e) =>
          onChange(e.target.value ? { courseId: e.target.value } : null)}>
          <option value="">No course</option>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      {course && <label>Subject
        <select className="input" value={link?.subjectId ?? ''} onChange={(e) =>
          onChange(e.target.value ? { courseId: course.id, subjectId: e.target.value } : { courseId: course.id })}>
          <option value="">No subject</option>
          {course.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>}
    </div>
  );
}
