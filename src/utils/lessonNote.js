// Per-lesson description note: what was taught in this lesson
// (for example a Dua, Qirat practice, or any extra topic), saved
// with the lesson session and shown to the parent and the teacher.
export const LESSON_NOTE_MAX_LENGTH = 500;
export const LESSON_NOTE_LABEL = 'Lesson description';
export const LESSON_NOTE_PLACEHOLDER =
  'What was taught today? (Dua, Qirat, extra...)';

export const normalizeLessonNote = (value) =>
  String(value || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, LESSON_NOTE_MAX_LENGTH);
