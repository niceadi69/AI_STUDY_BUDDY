import type { CourseLink } from '../services/courses.ts';

export type NavRoute = 'dashboard' | 'chat' | 'summarizer' | 'quiz' | 'flashcards' | 'planner' | 'documents';

export type ThemeMode = 'light' | 'dark';

export type TutorMode = 'tutor' | 'socratic' | 'exam' | 'quick';

export type SummaryLength = 'short' | 'medium' | 'detailed';

export type SummaryStyle = 'bullets' | 'cornell' | 'flashcards';

export type QuizDifficulty = 'easy' | 'medium' | 'hard';

export type QuizQuestionType = 'mcq' | 'tf';

export type QuizSourceMode = 'notes' | 'handout';

export interface UserProfile {
  name: string;
  major: string;
  semester: string;
  dailyGoalMinutes: number;
  preferredTutorMode: TutorMode;
}

export interface StudyStats {
  streakDays: number;
  todayMinutes: number;
  weeklyHours: number[];
  weeklyLabels: string[];
  notesSummarized: number;
  quizzesCompleted: number;
  averageQuizScore: number;
  flashcardsReviewed: number;
}

export interface CourseItem {
  id: string;
  code: string;
  name: string;
  progress: number;
  nextTopic: string;
  color: string;
  modulesDone: number;
  modulesTotal: number;
}

export interface StudyTask {
  id: string;
  title: string;
  subject: string;
  dueLabel: string;
  priority: 'high' | 'medium' | 'low';
  completed: boolean;
}

export interface ActivityItem {
  id: string;
  type: 'chat' | 'summary' | 'quiz' | 'task';
  title: string;
  detail: string;
  timestamp: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  mode?: TutorMode;
  model?: string;
  provider?: 'groq' | 'local';
  isError?: boolean;
}

export interface ChatThread {
  id: string;
  title: string;
  subject: string;
  updatedAt: string;
  mode: TutorMode;
  messages: ChatMessage[];
  course?: CourseLink;
  documentIds?: string[];
}

export interface FlashcardPair {
  id: string;
  front: string;
  back: string;
}

export interface DifficultConcept {
  concept: string;
  simpleExplanation: string;
}

export interface SummaryResult {
  id: string;
  title: string;
  subject: string;
  sourceText: string;
  sourceDocumentId?: string;
  overview: string;
  keyPoints: string[];
  keyTerms: { term: string; definition: string }[];
  takeaways?: string[];
  difficultConcepts?: DifficultConcept[];
  studyQuestions: string[];
  flashcards: FlashcardPair[];
  length: SummaryLength | 'concise' | 'balanced';
  style: SummaryStyle;
  originalWords: number;
  summaryWords: number;
  savedMinutes: number;
  createdAt: string;
  model?: string;
  provider?: 'groq' | 'local';
  course?: CourseLink;
}

export interface QuizQuestion {
  id: string;
  type: QuizQuestionType;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  difficulty: QuizDifficulty;
  topic: string;
}

export interface QuizSession {
  id: string;
  title: string;
  subject: string;
  difficulty: QuizDifficulty;
  sourceMode: QuizSourceMode;
  questions: QuizQuestion[];
  createdAt: string;
}

export interface QuizAttempt {
  id: string;
  quizTitle: string;
  subject: string;
  difficulty: QuizDifficulty;
  scorePercent: number;
  correctCount: number;
  totalQuestions: number;
  durationSeconds: number;
  completedAt: string;
  course?: CourseLink;
}

export interface ToastMessage {
  id: string;
  text: string;
  variant: 'success' | 'info' | 'warning' | 'error';
}

