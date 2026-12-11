import { normalizeCodeQuestion, type CodeQuestion, type EditorPreferences } from '../types/code';
import { readJson, writeJson } from './safeStorage';

// TEMPORARY, BROWSER-ONLY. The backend has no fields for these yet, so they live in localStorage, keyed by exam id:
// subject, planned total marks and how the questions are being entered. They are not shared between browsers and disappear
// if the browser data is cleared. No API call is made for any of it.
//
// Code questions are NOT kept here any more: they are stored by the backend with the other questions. Earlier versions
// did keep them in this browser, so the old copies are still read (never written) to offer saving them to the exam.

export type QuestionMethod = 'manual' | 'word';

export interface ExamExtras {
  subjectId: string | null;
  totalMarks: number | null;
  method: QuestionMethod | null; // chosen once per exam
}

const key = (examId: string) => `examExtras.${examId}`;
const empty = (): ExamExtras => ({ subjectId: null, totalMarks: null, method: null });

type Stored = Partial<ExamExtras> & { codeQuestions?: Array<Partial<CodeQuestion> & { autocomplete?: boolean }> };

export function getExtras(examId: string): ExamExtras {
  const { subjectId, totalMarks, method } = { ...empty(), ...readJson<Stored>(key(examId), {}) };
  return { subjectId, totalMarks, method };
}

// Writes only the fields above. Whatever else is stored under the key (the old code questions) is left as it is until it is
// moved to the backend or discarded.
export function saveExtras(examId: string, patch: Partial<ExamExtras>): ExamExtras {
  const next = { ...getExtras(examId), ...patch };
  writeJson(key(examId), { ...readJson<Stored>(key(examId), {}), ...next });
  return next;
}

// Code questions an earlier version saved in this browser, for exam `examId`. They are not in the exam on the server.
export function legacyCodeQuestions(examId: string): CodeQuestion[] {
  return (readJson<Stored>(key(examId), {}).codeQuestions ?? []).map(normalizeCodeQuestion);
}

// Forgets one old browser copy (after it was saved to the exam, or when it is dismissed).
export function removeLegacyCodeQuestion(examId: string, questionId: string): void {
  const stored = readJson<Stored>(key(examId), {});
  if (!stored.codeQuestions) return;
  writeJson(key(examId), { ...stored, codeQuestions: stored.codeQuestions.filter((item) => item.id !== questionId) });
}

export const newLocalId = () => `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

// A student's editor choices live for the browser session only (sessionStorage), per exam and question.
const prefKey = (examId: string, questionId: string) => `editorPrefs.${examId}.${questionId}`;

export function readPreferences(examId: string, questionId: string): Partial<EditorPreferences> {
  try {
    const raw = window.sessionStorage.getItem(prefKey(examId, questionId));
    return raw ? (JSON.parse(raw) as Partial<EditorPreferences>) : {};
  } catch {
    return {};
  }
}

export function writePreferences(examId: string, questionId: string, prefs: EditorPreferences): void {
  try {
    window.sessionStorage.setItem(prefKey(examId, questionId), JSON.stringify(prefs));
  } catch {
    // Not stored: the editor keeps working with what is on screen.
  }
}
