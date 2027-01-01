import fs from 'fs';
import path from 'path';
import { teachingApi } from '../src/api/api';
import { normalizeRukuSummary, nextRukuNumber, rukuState, canRepeatRuku, rukuAyahRange } from '../src/utils/quranRuku';

const ok = (body) => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(body)) });
const session = (overall, status = 'Completed') => {
  const r = rukuAyahRange(overall);
  return { surahNumber: r.startSurah, startAyah: r.startAyah, endAyah: r.endAyah, status, lessonDate: '2027-01-02' };
};

// Error 3 (2 Jan 2027): "could not mark complete. This is out of
// sequence..." There was no sequence guard: the backend 409 was a DB
// save failure (ayah-progress FK to the empty quran_ayahs dataset
// table) and screens mislabeled every 409 as out-of-sequence.
describe('mark ruku without sequence block', () => {
  let sessions; let payloads;
  beforeEach(() => {
    sessions = []; payloads = [];
    global.fetch = jest.fn((url, opts = {}) => {
      const u = String(url);
      if (u.includes('/api/quran/ayah-progress')) {
        const body = JSON.parse(opts.body); payloads.push(body);
        const overall = [1,2,3,5,41,556].find((n) => {
          const r = rukuAyahRange(n);
          return r.startSurah === body.surahNumber && r.startAyah === body.startAyah;
        });
        sessions.push(session(overall, body.status === 'Complete' ? 'Completed' : 'In Progress'));
        return ok({ status: body.status });
      }
      if (u.includes('/api/quran/lesson-sessions')) return ok([...sessions].reverse());
      if (u.includes('/api/quran/enrollments')) return ok([{ id: 5, studentId: 12, teacherId: 7, status: 'accepted' }]);
      return ok([]);
    });
  });

  it('Complete advances to next ruku; Repeat stays on same ruku with count', async () => {
    let summary = await teachingApi.markRukuComplete(12, 1, 7, 5);
    expect(summary.currentRukuOverall).toBe(2);
    const rep = await teachingApi.repeatRuku(12, 2, 7, 5);
    expect(rep.repeatCount).toBe(1);
    expect(rep.summary.currentRukuOverall).toBe(2); // stayed
    summary = await teachingApi.markRukuComplete(12, 2, 7, 5);
    expect(summary.currentRukuOverall).toBe(3);
  });

  it('out-of-order and re-marking same ruku do not error; current is first incomplete', async () => {
    let summary = await teachingApi.markRukuComplete(12, 5, 7, 5);
    expect(summary.completedRukuNumbers).toEqual([5]);
    expect(summary.currentRukuOverall).toBe(1);
    summary = await teachingApi.markRukuComplete(12, 5, 7, 5); // again
    expect(summary.completedRukus).toBe(1);
    summary = await teachingApi.markRukuComplete(12, 1, 7, 5);
    expect(summary.currentRukuOverall).toBe(2);
    expect(payloads).toHaveLength(3);
  });

  it('summary helpers: next is first incomplete, states use completed numbers', () => {
    const s = normalizeRukuSummary({ completedRukus: 2, completedRukuNumbers: [1, 5], currentRukuOverall: 2 });
    expect(nextRukuNumber(s)).toBe(2);
    expect(rukuState(5, s)).toBe('completed');
    expect(rukuState(2, s)).toBe('current');
    expect(rukuState(3, s)).toBe('upcoming');
    expect(canRepeatRuku(3)).toBe(true);
    expect(canRepeatRuku(557)).toBe(false);
  });

  it('no out-of-sequence guard or label remains; backend drops empty-dataset FK', () => {
    const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
    ['src/screens/QuranTeachingScreen.js','src/screens/alim/AlimStudentProfile.js',
     'src/screens/alim/AlimTeachingAttendance.js','src/api/api.js',
     'backend/api/AlimNext.Api/Controllers/QuranController.cs',
    ].forEach((p) => expect(read(p)).not.toMatch(/out of sequence/i));
    expect(read('backend/api/AlimNext.Api/Program.cs')).toMatch(/quran_ayah_progress[\s\S]*quran_ayahs/);
    expect(read('database/upgrade-features.sql')).not.toMatch(/FK_quran_ayah_progress_ayah/);
    // Complete in lesson detail marks the selected ruku and advances.
    const screen = read('src/screens/QuranTeachingScreen.js');
    expect(screen).toMatch(/markRukuComplete\(selectedRuku\)/);
    expect(screen).toMatch(/setSelectedRuku\(updated\.currentRukuOverall\)/);
  });
});
