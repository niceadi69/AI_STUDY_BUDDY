import { useCallback, useMemo } from 'react';
import { isLegacyDemoQuiz } from '../services/legacyQuizHistory.ts';
import type {
  ActivityItem,
  ChatThread,
  CourseItem,
  QuizAttempt,
  StudyTask,
  SummaryResult,
  UserProfile,
} from '../types/study.ts';
import { useLocalStorage } from './useLocalStorage.ts';

export function useStudyStore() {
  const [profile, setProfile] = useLocalStorage<UserProfile>('lumina_profile', {
    name: 'Student', major: '', semester: '', dailyGoalMinutes: 120, preferredTutorMode: 'tutor',
  });
  const [courses] = useLocalStorage<CourseItem[]>('lumina_courses', []);
  const [tasks, setTasks] = useLocalStorage<StudyTask[]>('lumina_tasks', []);
  const [activity, setActivity] = useLocalStorage<ActivityItem[]>('lumina_activity', []);
  const [chatThreads, setChatThreads] = useLocalStorage<ChatThread[]>(
    'lumina_threads',
    [],
  );
  const [savedSummaries, setSavedSummaries] = useLocalStorage<SummaryResult[]>(
    'lumina_summaries',
    [],
  );
  const [storedQuizAttempts, setQuizAttempts] = useLocalStorage<QuizAttempt[]>(
    'lumina_quiz_attempts',
    [],
  );
  const quizAttempts = useMemo(() => storedQuizAttempts.filter((attempt) => !isLegacyDemoQuiz(attempt)), [storedQuizAttempts]);

  const pushActivity = useCallback(
    (item: Omit<ActivityItem, 'id' | 'timestamp'>) => {
      setActivity((prev) => [
        { ...item, id: `act-${Date.now()}`, timestamp: 'Just now' },
        ...prev.slice(0, 9),
      ]);
    },
    [setActivity],
  );

  const toggleTask = useCallback(
    (taskId: string) => {
      setTasks((prev) =>
        prev.map((task) => {
          if (task.id !== taskId) return task;
          const nextCompleted = !task.completed;
          if (nextCompleted) {
            pushActivity({
              type: 'task',
              title: `Completed "${task.title}"`,
              detail: task.subject,
            });
          }
          return { ...task, completed: nextCompleted };
        }),
      );
    },
    [pushActivity, setTasks],
  );

  const addTask = useCallback(
    (title: string, subject: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      setTasks((prev) => [
        {
          id: `task-${Date.now()}`,
          title: trimmed,
          subject: subject || 'General',
          dueLabel: 'Today',
          priority: 'medium',
          completed: false,
        },
        ...prev,
      ]);
    },
    [setTasks],
  );

  const deleteTask = useCallback(
    (taskId: string) => {
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
    },
    [setTasks],
  );

  const recordSummary = useCallback(
    (summary: SummaryResult) => {
      setSavedSummaries((prev) => [summary, ...prev.slice(0, 14)]);
      pushActivity({
        type: 'summary',
        title: `Summarized ${summary.title}`,
        detail: `${summary.subject} · Saved ~${summary.savedMinutes} min`,
      });
    },
    [pushActivity, setSavedSummaries],
  );

  const deleteSummary = useCallback(
    (summaryId: string) => {
      setSavedSummaries((prev) => prev.filter((s) => s.id !== summaryId));
    },
    [setSavedSummaries],
  );

  const recordQuizAttempt = useCallback(
    (attempt: QuizAttempt) => {
      setQuizAttempts((prev) => [attempt, ...prev.slice(0, 19)]);
      pushActivity({
        type: 'quiz',
        title: `Scored ${attempt.scorePercent}% on ${attempt.quizTitle}`,
        detail: `${attempt.correctCount}/${attempt.totalQuestions} correct · ${attempt.difficulty} difficulty`,
      });
    },
    [pushActivity, setQuizAttempts],
  );

  const recordChatActivity = useCallback(
    (threadTitle: string, subject: string) => {
      pushActivity({
        type: 'chat',
        title: `Chatted about ${threadTitle}`,
        detail: `${subject} · AI Tutor session`,
      });
    },
    [pushActivity],
  );

  return {
    profile,
    setProfile,
    courses,
    tasks,
    activity,
    chatThreads,
    setChatThreads,
    savedSummaries,
    quizAttempts,
    toggleTask,
    addTask,
    deleteTask,
    recordSummary,
    deleteSummary,
    recordQuizAttempt,
    recordChatActivity,
  };
}
