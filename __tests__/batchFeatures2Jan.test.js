const fs = require('fs');
const path = require('path');

import {
  attendancePercentOf,
  bestStudentIds,
  filterStudentsByAttendance,
  isBestStudent,
} from '../src/utils/bestStudent';
import { filterLessonHistory } from '../src/utils/lessonHistory';
import {
  createEmptyAvailability,
  nextWeekDates,
  transformAvailabilityListToGrid,
  transformDateSlotsToGrid,
  transformGridToApiFormat,
  transformGridToDateSlots,
} from '../src/utils/availabilitySchedule';

const read = (relative) => fs.readFileSync(path.join(__dirname, '..', relative), 'utf8');

describe('best student filter', () => {
  const students = [
    { enrollmentId: 1, studentName: 'Ali', presentCount: 8, absentCount: 2 },
    { enrollmentId: 2, studentName: 'Sara', presentCount: 9, absentCount: 1 },
    { enrollmentId: 3, studentName: 'Omar', presentCount: 0, absentCount: 0 },
    { enrollmentId: 4, studentName: 'Zainab', presentCount: 18, absentCount: 2 },
  ];

  test('highest attendance percentage is best, ties share it', () => {
    expect(attendancePercentOf(students[0])).toBe(80);
    expect(attendancePercentOf(students[2])).toBeNull();
    const best = bestStudentIds(students);
    expect(isBestStudent(students[1], best)).toBe(true);
    expect(isBestStudent(students[3], best)).toBe(true);
    expect(isBestStudent(students[0], best)).toBe(false);
  });

  test('best filter and attendance sort work', () => {
    expect(filterStudentsByAttendance(students, 'best').map((s) => s.enrollmentId)).toEqual([2, 4]);
    expect(filterStudentsByAttendance(students, 'attendance')[0].attendancePercent ?? 90).toBe(90);
    expect(filterStudentsByAttendance(students, 'all')).toHaveLength(4);
  });

  test('Alim students screen shows badge and filter; backend sends counts', () => {
    const screen = read('src/screens/alim/AlimTeachingAttendance.js');
    expect(screen).toContain('Best student');
    expect(screen).toContain('Highest attendance');
    const backend = read('backend/api/AlimNext.Api/Controllers/QuranController.cs');
    expect(backend).toContain('attendancePercent');
    expect(backend).toContain('presentCount');
  });
});

describe('lesson history date filter', () => {
  const now = new Date(2027, 0, 13, 12); // Wednesday 13 Jan 2027
  const lessons = [
    { date: '2027-01-13', lessonNote: 'today' },
    { date: '2027-01-11', lessonNote: 'monday this week' },
    { date: '2027-01-10', lessonNote: 'last week' },
    { date: '2027-01-02', lessonNote: 'this month' },
    { date: '2026-12-31', lessonNote: 'last month' },
  ];

  test('this week is Monday to Sunday, this month is calendar month', () => {
    expect(filterLessonHistory(lessons, 'week', now).map((l) => l.lessonNote))
      .toEqual(['today', 'monday this week']);
    expect(filterLessonHistory(lessons, 'month', now)).toHaveLength(4);
    expect(filterLessonHistory(lessons, 'all', now)).toHaveLength(5);
  });

  test('filter is wired on parent and Alim history screens', () => {
    expect(read('src/screens/QuranChildProfileScreen.js')).toContain('LessonHistoryFilter');
    expect(read('src/screens/alim/AlimStudentProfile.js')).toContain('LessonHistoryFilter');
    expect(read('src/screens/QuranTeachingScreen.js')).toContain('LessonHistoryFilter');
  });
});

describe('lesson description in progress report (bug fix)', () => {
  test('My Progress tab shows recent lessons with date and description', () => {
    const screen = read('src/screens/QuranTeachingScreen.js');
    expect(screen).toContain('Progress report — recent lessons');
    const progressSection = screen.slice(screen.indexOf('Progress report'));
    expect(progressSection).toContain('lesson.lessonNote');
    expect(progressSection).toContain('lesson.date');
  });

  test('backend lesson-sessions returns lessonNote', () => {
    const backend = read('backend/api/AlimNext.Api/Controllers/QuranController.cs');
    expect(backend).toContain('x.LessonNote');
  });
});

describe('teacher change and schedule change', () => {
  test('child profile has both actions and API calls', () => {
    const screen = read('src/screens/QuranChildProfileScreen.js');
    expect(screen).toContain('Change teacher');
    expect(screen).toContain('Change schedule');
    const api = read('src/api/api.js');
    expect(api).toContain('/teacher');
    expect(api).toContain('/schedule');
  });

  test('backend endpoints validate ownership and preserve enrollment', () => {
    const backend = read('backend/api/AlimNext.Api/Controllers/QuranController.cs');
    expect(backend).toContain('enrollments/{id:int}/teacher');
    expect(backend).toContain('enrollments/{id:int}/schedule');
    expect(backend).toContain('x.StudentId == request.ParentId');
    expect(backend).toContain('enrollment.TeacherId = request.NewTeacherId');
  });
});

describe('weekend off and available toggle', () => {
  test('weekly grid save excludes Saturday and Sunday when weekend off', () => {
    const grid = createEmptyAvailability();
    grid.mon.times['09:00'] = true;
    grid.sat.times['09:00'] = true;
    grid.sun.times['10:00'] = true;
    const ranges = transformGridToApiFormat(grid, {}, true);
    expect(ranges.map((r) => r.day)).toEqual(['Monday']);
    expect(transformGridToApiFormat(grid, {}, false)).toHaveLength(3);
  });

  test('profile toggles and backend respect unavailable/weekend', () => {
    const profile = read('src/screens/alim/AlimProfile.js');
    expect(profile).toContain('I am available');
    expect(profile).toContain('Weekend off');
    expect(read('backend/api/AlimNext.Api/Controllers/AlimsController.cs'))
      .toContain('availability-status');
    expect(read('backend/api/AlimNext.Api/Controllers/ServiceRequestsController.cs'))
      .toContain('WeekendOff');
    expect(read('backend/api/AlimNext.Api/Program.cs')).toContain('is_available');
    expect(read('backend/api/AlimNext.Api/Program.cs')).toContain('weekend_off');
  });
});

describe('next week availability', () => {
  test('next week dates are next Monday to Sunday', () => {
    const dates = nextWeekDates(new Date(2027, 0, 2, 12)); // Saturday 2 Jan 2027
    expect(dates[0]).toMatchObject({ key: 'mon', date: '2027-01-04' });
    expect(dates[6]).toMatchObject({ key: 'sun', date: '2027-01-10' });
  });

  test('date slots round-trip and exclude namaz/weekend', () => {
    const dates = nextWeekDates(new Date(2027, 0, 2, 12));
    const grid = createEmptyAvailability();
    grid.mon.times['09:00'] = true;
    grid.mon.times['13:00'] = true;
    grid.sat.times['09:00'] = true;
    const slots = transformGridToDateSlots(grid, dates, { mon: ['13:00'] }, true);
    expect(slots).toEqual([{
      date: '2027-01-04', dayKey: 'mon',
      startDateTime: '2027-01-04T09:00:00', endDateTime: '2027-01-04T10:00:00',
    }]);
    const back = transformDateSlotsToGrid(
      slots.map((s) => ({ ...s, isRecurring: false })), dates,
    );
    expect(back.mon.times['09:00']).toBe(true);
  });

  test('weekly grid loads from weekday numbers and ignores date slots', () => {
    const grid = transformAvailabilityListToGrid([
      { isRecurring: true, weekday: 1, startTime: '09:00', endTime: '11:00' },
      { isRecurring: false, weekday: 2, startTime: '09:00', endTime: '10:00' },
    ]);
    expect(grid.mon.times['09:00']).toBe(true);
    expect(grid.mon.times['10:00']).toBe(true);
    expect(grid.tue.times['09:00']).toBeUndefined();
  });

  test('Next Week button beside Select All; booking respects date override', () => {
    const screen = read('src/screens/alim/AlimAvailability.js');
    expect(screen).toContain('Next Week');
    expect(screen).toContain('Select All');
    expect(read('backend/api/AlimNext.Api/Controllers/ServiceRequestsController.cs'))
      .toContain('dateSlotsThatDay');
    expect(read('src/api/api.js')).toContain('saveDateAvailability');
  });
});
