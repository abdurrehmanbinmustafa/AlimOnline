import {
  RUKU_PER_JUZ,
  TOTAL_JUZ,
  TOTAL_RUKUS,
  completedInJuz,
  estimateLabel,
  juzForRuku,
  juzState,
  lessonLabel,
  nextRukuNumber,
  normalizeRukuSummary,
  percentComplete,
  rukuRangeForJuz,
} from '../src/utils/quranRuku';

describe('ruku counts', () => {
  it('has 30 juz totalling 556 rukus', () => {
    expect(RUKU_PER_JUZ).toHaveLength(30);
    expect(TOTAL_JUZ).toBe(30);
    expect(RUKU_PER_JUZ.reduce((sum, count) => sum + count, 0)).toBe(556);
    expect(TOTAL_RUKUS).toBe(556);
  });

  it('matches the agreed per-juz counts', () => {
    expect([...RUKU_PER_JUZ]).toEqual([
      17, 17, 17, 14, 17, 14, 18, 18, 18, 17,
      16, 16, 18, 22, 22, 16, 17, 17, 19, 16,
      18, 18, 16, 20, 19, 19, 19, 20, 22, 39,
    ]);
  });
});

describe('juzForRuku', () => {
  it('locates the first ruku in juz 1', () => {
    expect(juzForRuku(1)).toEqual({
      juz: 1,
      rukuInJuz: 1,
      rukusInJuz: 17,
      overall: 1,
    });
  });

  it('locates juz boundaries', () => {
    expect(juzForRuku(17)).toMatchObject({ juz: 1, rukuInJuz: 17 });
    expect(juzForRuku(18)).toMatchObject({ juz: 2, rukuInJuz: 1 });
    // Juz 1-5 hold 17+17+17+14+17 = 82 rukus, so 83 starts juz 6.
    expect(juzForRuku(82)).toMatchObject({ juz: 5, rukuInJuz: 17 });
    expect(juzForRuku(83)).toMatchObject({ juz: 6, rukuInJuz: 1, rukusInJuz: 14 });
    expect(juzForRuku(88)).toMatchObject({ juz: 6, rukuInJuz: 6 });
  });

  it('locates the last ruku in juz 30', () => {
    expect(juzForRuku(556)).toEqual({
      juz: 30,
      rukuInJuz: 39,
      rukusInJuz: 39,
      overall: 556,
    });
    expect(juzForRuku(518)).toMatchObject({ juz: 30, rukuInJuz: 1 });
    expect(juzForRuku(517)).toMatchObject({ juz: 29, rukuInJuz: 22 });
  });

  it('rejects out-of-range and non-integer rukus', () => {
    expect(juzForRuku(0)).toBeNull();
    expect(juzForRuku(557)).toBeNull();
    expect(juzForRuku(-1)).toBeNull();
    expect(juzForRuku(1.5)).toBeNull();
    expect(juzForRuku(null)).toBeNull();
    expect(juzForRuku(undefined)).toBeNull();
    expect(juzForRuku('abc')).toBeNull();
  });
});

describe('rukuRangeForJuz', () => {
  it('gives overall ranges for first, middle and last juz', () => {
    expect(rukuRangeForJuz(1)).toEqual({
      juz: 1, count: 17, startOverall: 1, endOverall: 17,
    });
    expect(rukuRangeForJuz(6)).toEqual({
      juz: 6, count: 14, startOverall: 83, endOverall: 96,
    });
    expect(rukuRangeForJuz(30)).toEqual({
      juz: 30, count: 39, startOverall: 518, endOverall: 556,
    });
  });

  it('ranges tile 1..556 with no gaps', () => {
    let expectedStart = 1;
    for (let juz = 1; juz <= 30; juz += 1) {
      const range = rukuRangeForJuz(juz);
      expect(range.startOverall).toBe(expectedStart);
      expect(range.endOverall - range.startOverall + 1).toBe(range.count);
      expectedStart = range.endOverall + 1;
    }
    expect(expectedStart).toBe(557);
  });

  it('rejects invalid juz numbers', () => {
    expect(rukuRangeForJuz(0)).toBeNull();
    expect(rukuRangeForJuz(31)).toBeNull();
    expect(rukuRangeForJuz('x')).toBeNull();
  });
});

describe('juz progress state', () => {
  it('counts completed rukus inside a juz', () => {
    expect(completedInJuz(1, 0)).toBe(0);
    expect(completedInJuz(1, 17)).toBe(17);
    expect(completedInJuz(6, 87)).toBe(5);
    expect(completedInJuz(6, 556)).toBe(14);
    expect(completedInJuz(30, 556)).toBe(39);
  });

  it('marks juz rows completed, current or upcoming', () => {
    expect(juzState(1, 0)).toBe('current');
    expect(juzState(2, 0)).toBe('upcoming');
    expect(juzState(5, 87)).toBe('completed');
    expect(juzState(6, 87)).toBe('current');
    expect(juzState(7, 87)).toBe('upcoming');
    expect(juzState(30, 556)).toBe('completed');
  });

  it('computes percent complete', () => {
    expect(percentComplete(0)).toBe(0);
    expect(percentComplete(278)).toBe(50);
    expect(percentComplete(556)).toBe(100);
    expect(percentComplete(999)).toBe(100);
  });
});

describe('lessonLabel', () => {
  it('labels an overall ruku number', () => {
    expect(lessonLabel(1)).toBe('Juz 1 — Ruku 1 of 17 · جز 1 · رکوع 1 · Ruku 1 of 556');
    expect(lessonLabel(88)).toBe('Juz 6 — Ruku 6 of 14 · جز 6 · رکوع 6 · Ruku 88 of 556');
    expect(lessonLabel(556)).toBe('Juz 30 — Ruku 39 of 39 · جز 30 · رکوع 39 · Ruku 556 of 556');
  });

  it('labels a backend summary by its next lesson', () => {
    expect(lessonLabel({
      completedRukus: 87,
      currentJuz: 6,
      currentRukuInJuz: 6,
      currentRukuOverall: 88,
      isComplete: false,
    })).toBe('Juz 6 — Ruku 6 of 14 · جز 6 · رکوع 6 · Ruku 88 of 556');
  });

  it('labels a completed Quran', () => {
    expect(lessonLabel({ completedRukus: 556, isComplete: true }))
      .toBe('Quran completed · 556 of 556 rukus');
  });
});

describe('normalizeRukuSummary', () => {
  it('derives next lesson, remaining and percent from completed count', () => {
    const summary = normalizeRukuSummary({ customerId: 12, completedRukus: 87 });
    expect(summary).toMatchObject({
      customerId: 12,
      totalRukus: 556,
      completedRukus: 87,
      remainingRukus: 469,
      currentJuz: 6,
      currentRukuInJuz: 6,
      currentRukuOverall: 88,
      isComplete: false,
    });
    expect(summary.percentComplete).toBeCloseTo(15.6, 1);
    expect(nextRukuNumber(summary)).toBe(88);
  });

  it('keeps backend stats and estimate fields', () => {
    const summary = normalizeRukuSummary({
      customerId: 12,
      totalRukus: 556,
      completedRukus: 87,
      remainingRukus: 469,
      percentComplete: 15.65,
      currentJuz: 6,
      currentRukuInJuz: 6,
      currentRukuOverall: 88,
      isComplete: false,
      startDate: '2026-11-02',
      lastLessonDate: '2026-12-20',
      totalStudyDays: 42,
      absentDays: 6,
      presentLessons: 42,
      absentLessons: 6,
      rukusPerStudyDay: 2.07,
      estimatedStudyDaysRemaining: 227,
      estimatedCalendarDaysRemaining: 260,
      expectedCompletionDate: '2027-09-07',
    });
    expect(summary.totalStudyDays).toBe(42);
    expect(summary.absentDays).toBe(6);
    expect(summary.estimatedStudyDaysRemaining).toBe(227);
    expect(estimateLabel(summary)).toContain('About 227 study days left');
    expect(estimateLabel(summary)).toContain('Expected completion');
  });

  it('handles a brand-new student and a finished Quran', () => {
    expect(normalizeRukuSummary({ completedRukus: 0 })).toMatchObject({
      currentJuz: 1,
      currentRukuInJuz: 1,
      currentRukuOverall: 1,
      percentComplete: 0,
    });
    const done = normalizeRukuSummary({ completedRukus: 556, isComplete: true });
    expect(done.isComplete).toBe(true);
    expect(done.currentRukuOverall).toBeNull();
    expect(done.remainingRukus).toBe(0);
    expect(nextRukuNumber(done)).toBeNull();
    expect(estimateLabel(done)).toBe('All 556 rukus completed');
  });

  it('returns null without a summary object', () => {
    expect(normalizeRukuSummary(null)).toBeNull();
    expect(normalizeRukuSummary(undefined)).toBeNull();
    expect(nextRukuNumber(null)).toBeNull();
    expect(estimateLabel(null)).toBe('');
  });
});

describe('lesson detail helpers', () => {
  const { JUZ_AYAH_RANGES, rukuState, portionLabel } = require('../src/utils/quranRuku');
  it('has 30 juz ranges', () => { expect(JUZ_AYAH_RANGES).toHaveLength(30); });
  it('states by completed count', () => {
    expect(rukuState(87, 87)).toBe('completed');
    expect(rukuState(88, 87)).toBe('current');
    expect(rukuState(89, 87)).toBe('upcoming');
  });
  it('portion label for ruku 88', () => {
    expect(portionLabel(88)).toContain('Ruku 6 of Juz 6');
    expect(portionLabel(88)).toContain('4:148–5:81');
    // Exact ruku portion (Tanzil): Surah 5:12 se 5:19 tak, 8 ayahs.
    expect(portionLabel(88)).toContain('Surah 5:12 to 5:19');
    expect(portionLabel(88)).toContain('8 ayahs in total');
  });
});

describe('exact ruku ayah ranges (Tanzil dataset)', () => {
  const {
    RUKU_STARTS, SURAH_AYAH_COUNTS, TOTAL_AYAHS,
    rukuAyahRange, rukuRangeLabel, canRepeatRuku,
  } = require('../src/utils/quranRuku');

  it('has 556 ruku starts and 114 surah ayah counts totalling 6236', () => {
    expect(RUKU_STARTS).toHaveLength(556);
    expect(RUKU_STARTS[0]).toBe('1:1');
    expect(RUKU_STARTS[555]).toBe('114:1');
    expect(SURAH_AYAH_COUNTS).toHaveLength(114);
    expect(TOTAL_AYAHS).toBe(6236);
  });

  it('per-juz ruku-start counts reproduce RUKU_PER_JUZ', () => {
    // Juz ayah spans (standard): count starts inside each span.
    const offsets = [];
    let next = 0;
    SURAH_AYAH_COUNTS.forEach((count) => { offsets.push(next); next += count; });
    const globalOf = (ref) => {
      const [surah, ayah] = ref.split(':').map(Number);
      return offsets[surah - 1] + ayah;
    };
    const juzStarts = [
      '1:1', '2:142', '2:253', '3:93', '4:24', '4:148', '5:82', '6:111',
      '7:88', '8:41', '9:93', '11:6', '12:53', '15:1', '17:1', '18:75',
      '21:1', '23:1', '25:21', '27:56', '29:46', '33:31', '36:28', '39:32',
      '41:47', '46:1', '51:31', '58:1', '67:1', '78:1',
    ].map(globalOf);
    const starts = RUKU_STARTS.map(globalOf);
    const counts = juzStarts.map((start, index) => {
      const end = index < 29 ? juzStarts[index + 1] : TOTAL_AYAHS + 1;
      return starts.filter((g) => g >= start && g < end).length;
    });
    expect(counts).toEqual([...RUKU_PER_JUZ]);
  });

  it('ranges are contiguous and cover all 6236 ayahs, no gap/overlap', () => {
    const offsets = [];
    let next = 0;
    SURAH_AYAH_COUNTS.forEach((count) => { offsets.push(next); next += count; });
    let expectedStart = 1;
    let covered = 0;
    for (let overall = 1; overall <= 556; overall += 1) {
      const range = rukuAyahRange(overall);
      const startGlobal = offsets[range.startSurah - 1] + range.startAyah;
      const endGlobal = offsets[range.endSurah - 1] + range.endAyah;
      expect(startGlobal).toBe(expectedStart);
      expect(range.ayahCount).toBe(endGlobal - startGlobal + 1);
      expect(range.ayahCount).toBeGreaterThan(0);
      covered += range.ayahCount;
      expectedStart = endGlobal + 1;
    }
    expect(covered).toBe(6236);
    expect(expectedStart).toBe(6237);
  });

  it('spot checks: first, juz boundaries, ruku 88, last', () => {
    expect(rukuRangeLabel(1)).toBe('Surah 1:1–1:7 · 7 ayahs');
    expect(rukuRangeLabel(17)).toBe('Surah 2:130–2:141 · 12 ayahs');
    expect(rukuRangeLabel(18)).toBe('Surah 2:142–2:147 · 6 ayahs');
    // Juz 3 begins mid-ruku (2:253 inside ruku 34); ruku 35 starts 2:254.
    expect(rukuRangeLabel(34)).toBe('Surah 2:249–2:253 · 5 ayahs');
    expect(rukuRangeLabel(35)).toBe('Surah 2:254–2:257 · 4 ayahs');
    // Juz 6 Ruku 6 = overall 88.
    expect(rukuAyahRange(88)).toEqual({
      overall: 88, startSurah: 5, startAyah: 12,
      endSurah: 5, endAyah: 19, ayahCount: 8,
    });
    expect(rukuRangeLabel(518)).toBe('Surah 78:1–78:30 · 30 ayahs');
    expect(rukuRangeLabel(556)).toBe('Surah 114:1–114:6 · 6 ayahs');
    expect(rukuAyahRange(0)).toBeNull();
    expect(rukuAyahRange(557)).toBeNull();
    expect(rukuRangeLabel('x')).toBe('');
  });

  it('repeat eligibility: completed + current allowed, upcoming locked', () => {
    expect(canRepeatRuku(87, 87)).toBe(true); // completed
    expect(canRepeatRuku(88, 87)).toBe(true); // current
    expect(canRepeatRuku(89, 87)).toBe(true); // any ruku, no sequence lock
    expect(canRepeatRuku(1, 0)).toBe(true); // first lesson
    expect(canRepeatRuku(2, 0)).toBe(true);
    expect(canRepeatRuku(556, 556)).toBe(true); // finished: revision ok
    expect(canRepeatRuku(557, 556)).toBe(false);
  });

  it('normalizeRukuSummary carries permanent repeat counts', () => {
    const summary = normalizeRukuSummary({
      completedRukus: 87,
      repeatCounts: { 88: 3, 40: 2, 999: 5, 41: 0, x: 1 },
      totalRepeats: 99, // recomputed from the sanitized map
    });
    expect(summary.repeatCounts).toEqual({ 88: 3, 40: 2 });
    expect(summary.totalRepeats).toBe(5);
    // Older payload without repeatCounts still normalizes (backward compat).
    const legacy = normalizeRukuSummary({ completedRukus: 87 });
    expect(legacy.repeatCounts).toEqual({});
    expect(legacy.totalRepeats).toBe(0);
  });
});
