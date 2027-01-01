// Lesson history date filter: All / This week / This month.
// Week = calendar week starting Monday; month = calendar month.
export const LESSON_HISTORY_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'week', label: 'This week' },
  { key: 'month', label: 'This month' },
];

const dateOnly = (value) => {
  const raw = String(value || '').slice(0, 10);
  const date = new Date(`${raw}T12:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const lessonDateOf = (lesson) =>
  lesson?.date || lesson?.lessonDate || lesson?.attendanceDate || null;

export const filterLessonHistory = (lessons, filter = 'all', now = new Date()) => {
  const list = Array.isArray(lessons) ? lessons : [];
  if (filter !== 'week' && filter !== 'month') return list;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  let from;
  let to;
  if (filter === 'month') {
    from = new Date(today.getFullYear(), today.getMonth(), 1, 12);
    to = new Date(today.getFullYear(), today.getMonth() + 1, 0, 12);
  } else {
    const mondayOffset = (today.getDay() + 6) % 7;
    from = new Date(today);
    from.setDate(today.getDate() - mondayOffset);
    to = new Date(from);
    to.setDate(from.getDate() + 6);
  }
  return list.filter((lesson) => {
    const date = dateOnly(lessonDateOf(lesson));
    return date && date >= from && date <= to;
  });
};
