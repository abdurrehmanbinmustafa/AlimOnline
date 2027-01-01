const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

import { teachingApi } from '../src/api/api';
import {
  LESSON_NOTE_LABEL,
  LESSON_NOTE_MAX_LENGTH,
  LESSON_NOTE_PLACEHOLDER,
  normalizeLessonNote,
} from '../src/utils/lessonNote';
import { normalizeRukuSummary } from '../src/utils/quranRuku';

const ok = (body) => Promise.resolve({
  ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(body)),
});

describe('per-lesson description note', () => {
  test('normalize: trim, control characters cleaned, max 500', () => {
    expect(normalizeLessonNote('  Dua taught today  ')).toBe('Dua taught today');
    expect(normalizeLessonNote('')).toBe('');
    expect(normalizeLessonNote(null)).toBe('');
    expect(normalizeLessonNote('   ')).toBe('');
    expect(normalizeLessonNote('x'.repeat(600))).toHaveLength(LESSON_NOTE_MAX_LENGTH);
  });

  test('UI text is professional English', () => {
    expect(LESSON_NOTE_LABEL).toBe('Lesson description');
    expect(LESSON_NOTE_PLACEHOLDER)
      .toBe('What was taught today? (Dua, Qirat, extra...)');
    const input = read('src/components/LessonNoteInput.js');
    expect(input).toContain('LESSON_NOTE_PLACEHOLDER');
    expect(input).toContain('(optional)');
  });

  test('Complete and Repeat payloads carry the lesson note', async () => {
    const payloads = [];
    global.fetch = jest.fn((url, opts = {}) => {
      const u = String(url);
      if (u.includes('/api/quran/ayah-progress')) {
        payloads.push(JSON.parse(opts.body));
        return ok({ status: 'Complete' });
      }
      if (u.includes('/api/quran/enrollments')) {
        return ok([{ id: 5, studentId: 12, teacherId: 7, status: 'accepted' }]);
      }
      return ok([]);
    });
    await teachingApi.markRukuComplete(12, 1, 7, 5, '  Qirat practice and Dua  ');
    await teachingApi.repeatRuku(12, 1, 7, 5, 'Extra: Namaz steps');
    await teachingApi.markRukuComplete(12, 2, 7, 5, '');
    expect(payloads[0]).toMatchObject({
      status: 'Complete', lessonNote: 'Qirat practice and Dua',
    });
    expect(payloads[1]).toMatchObject({
      status: 'Repeat', lessonNote: 'Extra: Namaz steps',
    });
    expect(payloads[2].lessonNote).toBeUndefined();
  });

  test('updateLessonNote sends a PUT with the normalized note', async () => {
    const calls = [];
    global.fetch = jest.fn((url, opts = {}) => {
      calls.push({ url: String(url), method: opts.method, body: JSON.parse(opts.body) });
      return ok({ id: 9, lessonNote: 'Dua' });
    });
    await teachingApi.updateLessonNote(9, 7, '  Dua  ');
    expect(calls[0].url).toContain('/api/quran/lesson-sessions/9/note');
    expect(calls[0].method).toBe('PUT');
    expect(calls[0].body).toEqual({ lessonNote: 'Dua' });
  });

  test('recent lessons keep their note through summary normalization', () => {
    const summary = normalizeRukuSummary({
      completedRukus: 1,
      recentLessons: [{
        id: 9, lessonDate: '2027-01-02', surahNumber: 1,
        startAyah: 1, endAyah: 7, status: 'Completed',
        lessonNote: '  Qirat and Dua  ',
      }, {
        id: 10, lessonDate: '2027-01-01', surahNumber: 1,
        startAyah: 1, endAyah: 7, status: 'In Progress',
      }],
    });
    expect(summary.recentLessons[0].lessonNote).toBe('Qirat and Dua');
    expect(summary.recentLessons[0].date).toBe('2027-01-02');
    expect(summary.recentLessons[1].lessonNote).toBe('');
  });

  test('note box on every marking screen, note shown on both sides', () => {
    [
      'src/screens/QuranTeachingScreen.js',
      'src/screens/alim/AlimStudentProfile.js',
      'src/screens/alim/AlimTeachingAttendance.js',
      'src/screens/alim/AlimParentProfile.js',
    ].forEach((rel) => {
      expect(read(rel)).toContain('LessonNoteInput');
    });
    [
      'src/screens/QuranTeachingScreen.js',
      'src/screens/QuranChildProfileScreen.js',
      'src/screens/alim/AlimStudentProfile.js',
      'src/screens/alim/AlimParentProfile.js',
    ].forEach((rel) => {
      expect(read(rel)).toContain('lessonNote');
    });
    const student = read('src/screens/alim/AlimStudentProfile.js');
    expect(student).toContain('Add description');
    expect(student).toContain('Edit description');
    expect(student).toContain('updateLessonNote');
  });

  test('backend: column, auto-upgrade, validation, endpoints return note', () => {
    const controller = read('backend/api/AlimNext.Api/Controllers/QuranController.cs');
    expect(controller).toContain('NormalizeLessonNote(request.LessonNote)');
    expect(controller).toContain('Lesson description must be 500 characters or fewer.');
    expect(controller).toContain('LessonNote = lessonNote');
    expect(controller).toContain('[HttpPut("lesson-sessions/{id:int}/note")]');
    expect(controller).toContain('x.LessonNote');
    const model = read('backend/api/AlimNext.Api/Models/DomainModels.cs');
    expect(model).toContain('public string? LessonNote { get; set; }');
    const context = read('backend/api/AlimNext.Api/Data/AlimNextDbContext.cs');
    expect(context).toContain('HasColumnName("lesson_note").HasMaxLength(500)');
    const program = read('backend/api/AlimNext.Api/Program.cs');
    expect(program).toContain("COL_LENGTH('dbo.quran_lesson_sessions', 'lesson_note')");
    expect(program).toContain('ADD lesson_note NVARCHAR(500) NULL');
    ['database/sql-server-schema.sql', 'database/upgrade-features.sql'].forEach((rel) => {
      expect(read(rel)).toContain('lesson_note NVARCHAR(500) NULL');
    });
  });

  test('recent UI additions are English, no Roman Urdu UI strings', () => {
    const banned = [
      'KI ARABIC', 'Is ruku ki', 'apni cheez likhein', 'Maslan Qaida',
      'Kam az kam', 'Kitna parhna hai', 'Repeat kiya', 'din padha',
      'chhuttiyan', 'ke naam se show hogi', 'Tajweed ke saath',
      'yaad karwana', 'Rozana tilawat', 'bhej di gayi hai',
      'Confirm karne par', 'attendance aur ruku', 'enrolled nahi hai',
    ];
    const files = [
      'src/screens/QuranTeachingScreen.js',
      'src/screens/QuranTutorSearchScreen.js',
      'src/screens/QuranChildProfileScreen.js',
      'src/screens/ProfileScreen.js',
      'src/screens/SignupScreen.js',
      'src/screens/alim/AlimProfile.js',
      'src/screens/alim/AlimStudentProfile.js',
      'src/screens/alim/AlimTeachingAttendance.js',
      'src/screens/alim/AlimParentProfile.js',
      'src/screens/booking/Step5_ReviewConfirm.js',
      'src/components/RukuArabicText.js',
      'src/components/LessonNoteInput.js',
      'src/utils/courseTypes.js',
      'src/utils/quranRuku.js',
      'src/utils/lessonNote.js',
    ];
    files.forEach((rel) => {
      const text = read(rel);
      banned.forEach((phrase) => {
        expect(text).not.toContain(phrase);
      });
    });
    expect(read('src/screens/QuranTeachingScreen.js'))
      .toContain('ARABIC OF THE CURRENT RUKU');
    expect(read('src/screens/QuranTutorSearchScreen.js'))
      .toContain('Custom / Other (write your own)');
    expect(read('src/screens/QuranTutorSearchScreen.js'))
      .toContain('For example Qaida, Duas, Namaz');
  });

  test('My Progress: no Find a Quran teacher button, Upcoming stays, My Children keeps its button', () => {
    const screen = read('src/screens/QuranTeachingScreen.js');
    const progress = screen.slice(screen.indexOf('UPCOMING SESSION') - 2000);
    expect(progress).toContain('UPCOMING SESSION');
    expect(progress).toContain('Attendance Summary');
    // The green button that sat with Upcoming/Attendance is gone:
    // only the Learn Quran tab keeps one Find button in this screen.
    expect(screen.match(/Find a Quran teacher/g)).toHaveLength(1);
    const between = screen.slice(
      screen.lastIndexOf('{rukuCard}', screen.indexOf('UPCOMING SESSION')),
      screen.indexOf('UPCOMING SESSION'),
    );
    expect(between).not.toContain('bookButton');
    // My Children / child profile buttons are untouched.
    expect(read('src/screens/QuranChildrenScreen.js'))
      .toContain('Find Quran teacher for {child.name}');
    expect(read('src/screens/QuranChildProfileScreen.js'))
      .toContain('Find Quran teacher for {child.name}');
  });
});
