// Best student = highest attendance percentage among the Alim's
// students (at least one marked class). Ties share the badge.
export const attendancePercentOf = (student) => {
  if (student?.attendancePercent !== null && student?.attendancePercent !== undefined) {
    const value = Number(student.attendancePercent);
    return Number.isFinite(value) ? value : null;
  }
  const present = Number(student?.presentCount ?? 0);
  const absent = Number(student?.absentCount ?? 0);
  return present + absent > 0 ? Math.round((present / (present + absent)) * 100) : null;
};

export const bestStudentIds = (students) => {
  const scored = (Array.isArray(students) ? students : [])
    .map((student) => ({ student, percent: attendancePercentOf(student) }))
    .filter((entry) => entry.percent !== null);
  if (!scored.length) return new Set();
  const best = Math.max(...scored.map((entry) => entry.percent));
  return new Set(
    scored
      .filter((entry) => entry.percent === best)
      .map((entry) => String(entry.student.enrollmentId ?? entry.student.appointmentId ?? entry.student.id)),
  );
};

export const isBestStudent = (student, bestIds) =>
  Boolean(bestIds?.has(String(student?.enrollmentId ?? student?.appointmentId ?? student?.id)));

// Filter/sort for the Alim students list: 'all' keeps order,
// 'best' shows only best students, 'attendance' sorts high to low.
export const filterStudentsByAttendance = (students, mode = 'all') => {
  const list = Array.isArray(students) ? [...students] : [];
  if (mode === 'best') {
    const bestIds = bestStudentIds(list);
    return list.filter((student) => isBestStudent(student, bestIds));
  }
  if (mode === 'attendance') {
    return list.sort(
      (a, b) => (attendancePercentOf(b) ?? -1) - (attendancePercentOf(a) ?? -1),
    );
  }
  return list;
};
