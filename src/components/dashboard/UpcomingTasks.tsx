import { useState, type FormEvent } from 'react';
import type { StudyTask } from '../../types/study.ts';
import { Badge } from '../ui/Badge.tsx';
import { Button } from '../ui/Button.tsx';
import { Card, CardHeader } from '../ui/Card.tsx';
import { CheckIcon, PlusIcon, TrashIcon } from '../ui/Icons.tsx';

interface UpcomingTasksProps {
  tasks: StudyTask[];
  onToggleTask: (id: string) => void;
  onAddTask: (title: string, subject: string) => void;
  onDeleteTask: (id: string) => void;
}

export function UpcomingTasks({
  tasks,
  onToggleTask,
  onAddTask,
  onDeleteTask,
}: UpcomingTasksProps) {
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');

  const pendingCount = tasks.filter((t) => !t.completed).length;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddTask(title, subject);
    setTitle('');
  };

  return (
    <Card style={{ padding: 22 }} className="animate-slide-up stagger-3">
      <CardHeader
        title="Study Checklist"
        subtitle={`${pendingCount} task${pendingCount === 1 ? '' : 's'} remaining`}
        action={
          <Badge variant={pendingCount === 0 ? 'success' : 'accent'}>
            {pendingCount === 0 ? 'All done' : 'Active'}
          </Badge>
        }
      />

      <form
        onSubmit={handleSubmit}
        style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}
      >
        <input
          className="input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add a study task..."
          aria-label="New study task"
          style={{ flex: '1 1 180px', padding: '9px 12px', fontSize: 13 }}
        />
        <input
          className="input"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          aria-label="Task subject"
          placeholder="Subject (optional)"
          style={{ width: 140, padding: '9px 10px', fontSize: 12.5 }}
        />
        <Button type="submit" variant="primary" size="sm" disabled={!title.trim()}>
          <PlusIcon size={15} />
          Add
        </Button>
      </form>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 270, overflowY: 'auto' }}>
        {tasks.length === 0 ? (
          <div
            style={{
              padding: '26px 16px',
              textAlign: 'center',
              color: 'var(--text-muted)',
              fontSize: 13,
              background: 'var(--bg-surface-muted)',
              borderRadius: 'var(--radius-md)',
              border: '1px dashed var(--border-default)',
            }}
          >
            No tasks yet — add your next study milestone above.
          </div>
        ) : (
          tasks.map((task) => (
            <div
              key={task.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 11,
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-subtle)',
                background: task.completed ? 'var(--bg-surface-muted)' : 'var(--bg-surface)',
                transition: 'all var(--transition-fast)',
              }}
            >
              <button
                type="button"
                aria-label={task.completed ? `Mark "${task.title}" incomplete` : `Complete "${task.title}"`}
                onClick={() => onToggleTask(task.id)}
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 7,
                  border: task.completed ? 'none' : '1.5px solid var(--border-strong)',
                  background: task.completed ? 'var(--success)' : 'transparent',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  transition: 'all var(--transition-fast)',
                }}
              >
                {task.completed && <CheckIcon size={13} />}
              </button>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 500,
                    color: task.completed ? 'var(--text-subtle)' : 'var(--text-primary)',
                    textDecoration: task.completed ? 'line-through' : 'none',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {task.title}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 3 }}>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>
                    {task.subject}
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--text-subtle)' }}>· {task.dueLabel}</span>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-ghost btn-icon btn-sm"
                onClick={() => onDeleteTask(task.id)}
                aria-label={`Delete task "${task.title}"`}
                style={{ color: 'var(--text-subtle)' }}
              >
                <TrashIcon size={14} />
              </button>
            </div>
          ))
        )}
      </div>
    </Card>
  );
}
