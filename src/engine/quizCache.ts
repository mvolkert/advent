import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { LlmAnswer } from '../types.js';

export interface ScannedQuizEntry {
  calendarId: string;
  calendarName: string;
  url: string;
  question: string;
  options: string[];
  hasTextInput: boolean;
}

export interface QuizQuestionsFile {
  date: string;
  questions: Record<string, ScannedQuizEntry>;
}

export interface QuizAnswerEntry {
  answer: string;
  optionIndex: number | null;
  reasoning?: string;
}

export interface QuizAnswersFile {
  date: string;
  answers: Record<string, QuizAnswerEntry>;
}

export function saveScannedQuestions(
  filePath: string,
  dateKey: string,
  entries: ScannedQuizEntry[],
): void {
  const questions: Record<string, ScannedQuizEntry> = {};
  for (const entry of entries) {
    questions[entry.calendarId] = entry;
  }
  const payload: QuizQuestionsFile = { date: dateKey, questions };
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf-8');
}

export function loadCachedAnswer(
  filePath: string,
  dateKey: string,
  calendarId: string,
): LlmAnswer | null {
  if (!existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(readFileSync(filePath, 'utf-8')) as Partial<QuizAnswersFile>;
    if (parsed.date !== dateKey || !parsed.answers) return null;
    const entry = parsed.answers[calendarId];
    if (!entry || typeof entry.answer !== 'string') return null;
    return {
      answer: entry.answer,
      optionIndex: typeof entry.optionIndex === 'number' ? entry.optionIndex : null,
      confidence: 1.0,
      reasoning: entry.reasoning ?? 'Aus Tages-Cache (data/quiz-answers.json)',
    };
  } catch {
    return null;
  }
}

export function saveCachedAnswer(
  filePath: string,
  dateKey: string,
  calendarId: string,
  answer: LlmAnswer,
): void {
  let payload: QuizAnswersFile = { date: dateKey, answers: {} };
  if (existsSync(filePath)) {
    try {
      const existing = JSON.parse(readFileSync(filePath, 'utf-8')) as Partial<QuizAnswersFile>;
      if (existing.date === dateKey && existing.answers) {
        payload = { date: dateKey, answers: { ...existing.answers } };
      }
    } catch {
      // Overwrite invalid file
    }
  }

  payload.answers[calendarId] = {
    answer: answer.answer,
    optionIndex: answer.optionIndex,
    reasoning: answer.reasoning,
  };
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf-8');
}
