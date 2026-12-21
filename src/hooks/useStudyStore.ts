import { useCallback } from 'react';
import {
  INITIAL_ACTIVITY,
  INITIAL_CHAT_THREADS,
  INITIAL_COURSES,
  INITIAL_PROFILE,
  INITIAL_QUIZ_ATTEMPTS,
  INITIAL_SAVED_SUMMARIES,
  INITIAL_STATS,
  INITIAL_TASKS,
} from '../data/sampleData.ts';
import type {
  ActivityItem,
  ChatThread,
  CourseItem,
  QuizAttempt,
  StudyStats,
  StudyTask,
  SummaryResult,
  UserProfile,
} from '../types/study.ts';
import { useLocalStorage } from './useLocalStorage.ts';

export function useStudyStore() {
  const [profile, setProfile] = useLocalStorage<UserProfile>('lumina_profile', INITIAL_PROFILE);
  const [stats, setStats] = useLocalStorage<StudyStats>('lumina_stats', INITIAL_STATS);
  const [courses, setCourses] = useLocalStorage<CourseItem[]>('lumina_courses', INITIAL_COURSES);
  const [tasks, setTasks] = useLocalStorage<StudyTask[]>('lumina_tasks', INITIAL_TASKS);
  const [activity, setActivity] = useLocalStorage<ActivityItem[]>('lumina_activity', INITIAL_ACTIVITY);
  const [chatThreads, setChatThreads] = useLocalStorage<ChatThread[]>(
    'lumina_threads',
    INITIAL_CHAT_THREADS,
  );
  const [savedSummaries, setSavedSummaries] = useLocalStorage<SummaryResult[]>(
    'lumina_summaries',
    INITIAL_SAVED_SUMMARIES,
  );
  const [quizAttempts, setQuizAttempts] = useLocalStorage<QuizAttempt[]>(
    'lumina_quiz_attempts',
    INITIAL_QUIZ_ATTEMPTS,
  );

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
              detail: `${task.subject} · +15 study min`,
            });
            setStats((s) => ({ ...s, todayMinutes: s.todayMinutes + 15 }));
          }
          return { ...task, completed: nextCompleted };
        }),
      );
    },
    [pushActivity, setStats, setTasks],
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
      setStats((s) => ({
        ...s,
        notesSummarized: s.notesSummarized + 1,
        todayMinutes: s.todayMinutes + 8,
        flashcardsReviewed: s.flashcardsReviewed + summary.flashcards.length,
      }));
      pushActivity({
        type: 'summary',
        title: `Summarized ${summary.title}`,
        detail: `${summary.subject} · Saved ~${summary.savedMinutes} min`,
      });
    },
    [pushActivity, setSavedSummaries, setStats],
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
      setStats((s) => {
        const nextCount = s.quizzesCompleted + 1;
        const nextAvg = Math.round((s.averageQuizScore * s.quizzesCompleted + attempt.scorePercent) / nextCount);
        return {
          ...s,
          quizzesCompleted: nextCount,
          averageQuizScore: nextAvg,
          todayMinutes: s.todayMinutes + Math.max(3, Math.round(attempt.durationSeconds / 60)),
        };
      });
      pushActivity({
        type: 'quiz',
        title: `Scored ${attempt.scorePercent}% on ${attempt.quizTitle}`,
        detail: `${attempt.correctCount}/${attempt.totalQuestions} correct · ${attempt.difficulty} difficulty`,
      });
    },
    [pushActivity, setQuizAttempts, setStats],
  );

  const recordChatActivity = useCallback(
    (threadTitle: string, subject: string) => {
      setStats((s) => ({ ...s, todayMinutes: s.todayMinutes + 4 }));
      pushActivity({
        type: 'chat',
        title: `Chatted about ${threadTitle}`,
        detail: `${subject} · AI Tutor session`,
      });
    },
    [pushActivity, setStats],
  );

  const resetDemoData = useCallback(() => {
    setProfile(INITIAL_PROFILE);
    setStats(INITIAL_STATS);
    setCourses(INITIAL_COURSES);
    setTasks(INITIAL_TASKS);
    setActivity(INITIAL_ACTIVITY);
    setChatThreads(INITIAL_CHAT_THREADS);
    setSavedSummaries(INITIAL_SAVED_SUMMARIES);
    setQuizAttempts(INITIAL_QUIZ_ATTEMPTS);
  }, [
    setActivity,
    setChatThreads,
    setCourses,
    setProfile,
    setQuizAttempts,
    setSavedSummaries,
    setStats,
    setTasks,
  ]);

  return {
    profile,
    setProfile,
    stats,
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
    resetDemoData,
  };
}
