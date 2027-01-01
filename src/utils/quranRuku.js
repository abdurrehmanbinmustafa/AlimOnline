/**
 * Ruku-wise Quran tutoring helpers.
 *
 * The Quran is taught one ruku (section) at a time, in order, across
 * all 30 juz. There are 556 rukus in total; the counts below are the
 * number of rukus in each juz (juz 1 first, juz 30 last).
 *
 * Backend summary contract (camelCase) — see teachingApi.getRukuSummary:
 *   { customerId, totalRukus, completedRukus, remainingRukus,
 *     percentComplete, currentJuz, currentRukuInJuz, currentRukuOverall
 *     (the NEXT lesson), isComplete, startDate, lastLessonDate,
 *     totalStudyDays, absentDays, presentLessons, absentLessons,
 *     rukusPerStudyDay, estimatedStudyDaysRemaining,
 *     estimatedCalendarDaysRemaining, expectedCompletionDate,
 *     repeatCounts ({ overallRuku: count }), totalRepeats }
 */

export const RUKU_PER_JUZ = Object.freeze([
  17, 17, 17, 14, 17, 14, 18, 18, 18, 17,
  16, 16, 18, 22, 22, 16, 17, 17, 19, 16,
  18, 18, 16, 20, 19, 19, 19, 20, 22, 39,
]);

export const TOTAL_JUZ = RUKU_PER_JUZ.length;

export const TOTAL_RUKUS = RUKU_PER_JUZ.reduce((sum, count) => sum + count, 0);

// Overall ruku number (1-based) at which each juz starts.
const JUZ_STARTS = (() => {
  const starts = [];
  let next = 1;
  RUKU_PER_JUZ.forEach((count) => {
    starts.push(next);
    next += count;
  });
  return Object.freeze(starts);
})();

const toInteger = (value) => {
  const number = Number(value);
  return Number.isInteger(number) ? number : null;
};

/**
 * Locate an overall ruku number (1..556).
 * Returns { juz, rukuInJuz, rukusInJuz, overall } or null when the
 * number is not a valid ruku.
 */
export const juzForRuku = (overall) => {
  const ruku = toInteger(overall);
  if (ruku === null || ruku < 1 || ruku > TOTAL_RUKUS) {
    return null;
  }
  for (let index = TOTAL_JUZ - 1; index >= 0; index -= 1) {
    if (ruku >= JUZ_STARTS[index]) {
      return {
        juz: index + 1,
        rukuInJuz: ruku - JUZ_STARTS[index] + 1,
        rukusInJuz: RUKU_PER_JUZ[index],
        overall: ruku,
      };
    }
  }
  return null;
};

/**
 * Overall ruku range covered by a juz (1..30).
 * Returns { juz, count, startOverall, endOverall } or null.
 */
export const rukuRangeForJuz = (juz) => {
  const juzNumber = toInteger(juz);
  if (juzNumber === null || juzNumber < 1 || juzNumber > TOTAL_JUZ) {
    return null;
  }
  const startOverall = JUZ_STARTS[juzNumber - 1];
  const count = RUKU_PER_JUZ[juzNumber - 1];
  return {
    juz: juzNumber,
    count,
    startOverall,
    endOverall: startOverall + count - 1,
  };
};

/** How many rukus of a juz are done, given the overall completed count. */
export const completedInJuz = (juz, completedRukus) => {
  const range = rukuRangeForJuz(juz);
  if (!range) {
    return 0;
  }
  const completed = Math.max(0, Math.min(TOTAL_RUKUS, Number(completedRukus) || 0));
  return Math.max(0, Math.min(range.count, completed - range.startOverall + 1));
};

/** 'completed' | 'current' | 'upcoming' for a juz row in the juz list. */
export const juzState = (juz, completedRukus) => {
  const range = rukuRangeForJuz(juz);
  if (!range) {
    return 'upcoming';
  }
  const completed = Math.max(0, Math.min(TOTAL_RUKUS, Number(completedRukus) || 0));
  if (completed >= range.endOverall) {
    return 'completed';
  }
  if (completed >= range.startOverall - 1) {
    return 'current';
  }
  return 'upcoming';
};

export const percentComplete = (completedRukus, totalRukus = TOTAL_RUKUS) => {
  const total = Number(totalRukus) > 0 ? Number(totalRukus) : TOTAL_RUKUS;
  const completed = Math.max(0, Math.min(total, Number(completedRukus) || 0));
  return Math.round((completed / total) * 1000) / 10;
};

/**
 * Human label for a lesson. Accepts an overall ruku number, a
 * juzForRuku() result, or a backend ruku summary (whose current*
 * fields point at the next lesson).
 * e.g. "Juz 6 — Ruku 6 of 14 · جز 6 · رکوع 6 · Ruku 88 of 556"
 */
export const lessonLabel = (lesson) => {
  if (lesson && typeof lesson === 'object' && lesson.isComplete) {
    return `Quran completed · ${TOTAL_RUKUS} of ${TOTAL_RUKUS} rukus`;
  }
  let located = null;
  if (typeof lesson === 'number' || typeof lesson === 'string') {
    located = juzForRuku(lesson);
  } else if (lesson && typeof lesson === 'object') {
    located = juzForRuku(
      lesson.currentRukuOverall ?? lesson.overall ?? lesson.rukuNumber,
    );
    if (!located && lesson.currentJuz && lesson.currentRukuInJuz) {
      const range = rukuRangeForJuz(lesson.currentJuz);
      if (range) {
        located = juzForRuku(range.startOverall + Number(lesson.currentRukuInJuz) - 1);
      }
    }
  }
  if (!located) {
    return 'No ruku lesson yet';
  }
  return `Juz ${located.juz} — Ruku ${located.rukuInJuz} of ${located.rukusInJuz} · جز ${located.juz} · رکوع ${located.rukuInJuz} · Ruku ${located.overall} of ${TOTAL_RUKUS}`;
};

/**
 * Defensive normalisation of a backend ruku summary: fills derived
 * fields (remaining, percent, next lesson) when the payload omits
 * them and clamps counts into range, so screens can render safely
 * even against a partial response. Returns null for no summary.
 */
export const normalizeRukuSummary = (raw) => {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const totalRukus = Number(raw.totalRukus) > 0 ? Number(raw.totalRukus) : TOTAL_RUKUS;
  const completedRukus = Math.max(
    0,
    Math.min(totalRukus, Number(raw.completedRukus) || 0),
  );
  const completedRukuNumbers = Array.isArray(raw.completedRukuNumbers)
    ? [...new Set(raw.completedRukuNumbers.map(toInteger)
      .filter((n) => n !== null && n >= 1 && n <= TOTAL_RUKUS))].sort((a, b) => a - b)
    : [];
  const isComplete = Boolean(raw.isComplete) || completedRukus >= totalRukus;
  // Next step after Complete = first ruku not yet completed, so
  // out-of-order marks advance to the right ruku, not count+1.
  let nextOverall = isComplete ? null : completedRukus + 1;
  if (!isComplete && completedRukuNumbers.length) {
    const done = new Set(completedRukuNumbers);
    nextOverall = null;
    for (let n = 1; n <= TOTAL_RUKUS; n += 1) {
      if (!done.has(n)) { nextOverall = n; break; }
    }
  }
  const located = juzForRuku(raw.currentRukuOverall) && !isComplete
    ? juzForRuku(raw.currentRukuOverall)
    : juzForRuku(nextOverall);

  // Permanent per-ruku repeat counts from the backend
  // ({ "88": 3 }); drop anything that is not a real ruku/count so a
  // partial or older payload (no repeatCounts) still renders.
  const repeatCounts = {};
  if (raw.repeatCounts && typeof raw.repeatCounts === 'object') {
    Object.entries(raw.repeatCounts).forEach(([ruku, count]) => {
      const rukuNumber = toInteger(ruku);
      const repeats = toInteger(count);
      if (rukuNumber !== null && rukuNumber >= 1 && rukuNumber <= TOTAL_RUKUS
        && repeats !== null && repeats > 0) {
        repeatCounts[rukuNumber] = repeats;
      }
    });
  }

  const numberOrNull = (value) => {
    const number = Number(value);
    return value === null || value === undefined || Number.isNaN(number)
      ? null
      : number;
  };

  return {
    customerId: raw.customerId ?? null,
    totalRukus,
    completedRukus,
    completedRukuNumbers,
    remainingRukus: numberOrNull(raw.remainingRukus) ?? totalRukus - completedRukus,
    percentComplete: numberOrNull(raw.percentComplete)
      ?? percentComplete(completedRukus, totalRukus),
    currentJuz: isComplete ? TOTAL_JUZ : located?.juz ?? numberOrNull(raw.currentJuz),
    currentRukuInJuz: isComplete
      ? RUKU_PER_JUZ[TOTAL_JUZ - 1]
      : located?.rukuInJuz ?? numberOrNull(raw.currentRukuInJuz),
    currentRukuOverall: isComplete
      ? null
      : located?.overall ?? numberOrNull(raw.currentRukuOverall) ?? nextOverall,
    isComplete,
    startDate: raw.startDate ?? null,
    lastLessonDate: raw.lastLessonDate ?? null,
    totalStudyDays: numberOrNull(raw.totalStudyDays) ?? 0,
    absentDays: numberOrNull(raw.absentDays) ?? 0,
    presentLessons: numberOrNull(raw.presentLessons) ?? 0,
    absentLessons: numberOrNull(raw.absentLessons) ?? 0,
    rukusPerStudyDay: numberOrNull(raw.rukusPerStudyDay),
    estimatedStudyDaysRemaining: numberOrNull(raw.estimatedStudyDaysRemaining),
    estimatedCalendarDaysRemaining: numberOrNull(
      raw.estimatedCalendarDaysRemaining,
    ),
    expectedCompletionDate: raw.expectedCompletionDate ?? null,
    repeatCounts,
    totalRepeats: Object.values(repeatCounts).reduce((sum, count) => sum + count, 0),
    recentLessons: Array.isArray(raw.recentLessons)
      ? raw.recentLessons.map((lesson, index) => ({
        ...lesson,
        id: lesson.id ?? `lesson-${lesson.lessonDate || lesson.date || index}-${index}`,
        date: lesson.lessonDate || lesson.date,
        lessonNote: String(lesson.lessonNote || '').trim().slice(0, 500),
      }))
      : [],
  };
};

/** Next ruku number to mark complete, or null when finished/unknown. */
export const nextRukuNumber = (summary) => {
  const normalized = normalizeRukuSummary(summary);
  if (!normalized || normalized.isComplete) {
    return null;
  }
  return normalized.currentRukuOverall ?? normalized.completedRukus + 1;
};

/**
 * Short estimate line, e.g.
 * "About 227 study days left · Expected completion 12 Mar 2027".
 * Returns '' when the backend has no estimate yet.
 */
export const estimateLabel = (summary) => {
  const normalized = normalizeRukuSummary(summary);
  if (!normalized) {
    return '';
  }
  if (normalized.isComplete) {
    return 'All 556 rukus completed';
  }
  const parts = [];
  if (normalized.estimatedStudyDaysRemaining !== null) {
    parts.push(
      `About ${Math.ceil(normalized.estimatedStudyDaysRemaining)} study days left`,
    );
  }
  if (normalized.expectedCompletionDate) {
    parts.push(
      `Expected completion ${formatRukuDate(normalized.expectedCompletionDate)}`,
    );
  }
  return parts.join(' · ');
};

/** Locale date for summary dates; date-only strings stay on their day. */
export const formatRukuDate = (value) => {
  if (!value) {
    return '—';
  }
  const text = String(value);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text.slice(0, 10)) && text.length === 10
    ? new Date(`${text}T12:00:00`)
    : new Date(text);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
};

/**
 * Exact ayah range of every ruku.
 *
 * Source: Tanzil Quran metadata (quran-data.xml, CC BY 3.0,
 * https://tanzil.net/res/text/metadata/quran-data.xml) — the <rukus>
 * start references and <suras> ayah counts, fetched and verified
 * 2026-12-21. Cross-checked against AlQuran Cloud metadata
 * (https://api.alquran.cloud/v1/meta, itself Tanzil-derived): all 556
 * ruku starts, all 30 juz starts and all 114 surah ayah counts are
 * identical in both. Consistency with this file: counting the ruku
 * starts that fall inside each juz's ayah span reproduces
 * RUKU_PER_JUZ exactly for all 30 juz. Note a juz boundary often
 * falls mid-ruku (e.g. Juz 6 begins at 4:148 inside ruku 82, whose
 * start is 4:142), so a juz's first ruku can start a few ayahs after
 * the juz itself — that is the standard division, not an error.
 * A ruku's end ayah is the ayah just before the next ruku's start;
 * the last ruku ends at 114:6. Together the 556 ranges cover all
 * 6,236 ayahs with no gap or overlap (asserted in tests).
 */
export const SURAH_AYAH_COUNTS = Object.freeze([
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98,
  135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88,
  75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29,
  22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31,
  50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8,
  19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
]);

export const RUKU_STARTS = Object.freeze([
  // Juz 1 (rukus 1–17)
  '1:1', '2:1', '2:8', '2:21', '2:30', '2:40', '2:47', '2:60', '2:62', '2:72', '2:83',
  '2:87', '2:97', '2:104', '2:113', '2:122', '2:130',
  // Juz 2 (rukus 18–34)
  '2:142', '2:148', '2:153', '2:164', '2:168', '2:177', '2:183', '2:189', '2:197',
  '2:211', '2:217', '2:222', '2:229', '2:232', '2:236', '2:243', '2:249',
  // Juz 3 (rukus 35–51)
  '2:254', '2:258', '2:261', '2:267', '2:274', '2:282', '2:284', '3:1', '3:10',
  '3:21', '3:31', '3:42', '3:55', '3:64', '3:72', '3:81', '3:92',
  // Juz 4 (rukus 52–65)
  '3:102', '3:110', '3:121', '3:130', '3:144', '3:149', '3:156', '3:172', '3:181',
  '3:190', '4:1', '4:11', '4:15', '4:23',
  // Juz 5 (rukus 66–82)
  '4:26', '4:34', '4:43', '4:51', '4:60', '4:71', '4:77', '4:88', '4:92', '4:97',
  '4:101', '4:105', '4:113', '4:116', '4:127', '4:135', '4:142',
  // Juz 6 (rukus 83–96)
  '4:153', '4:163', '4:172', '5:1', '5:6', '5:12', '5:20', '5:27', '5:35', '5:44',
  '5:51', '5:57', '5:67', '5:78',
  // Juz 7 (rukus 97–114)
  '5:87', '5:94', '5:101', '5:109', '5:116', '6:1', '6:11', '6:21', '6:31', '6:42',
  '6:51', '6:56', '6:61', '6:71', '6:83', '6:91', '6:95', '6:101',
  // Juz 8 (rukus 115–132)
  '6:111', '6:122', '6:130', '6:141', '6:145', '6:151', '6:155', '7:1', '7:11',
  '7:26', '7:32', '7:40', '7:48', '7:54', '7:59', '7:65', '7:73', '7:85',
  // Juz 9 (rukus 133–150)
  '7:94', '7:100', '7:109', '7:127', '7:130', '7:142', '7:148', '7:152', '7:158',
  '7:163', '7:172', '7:182', '7:189', '8:1', '8:11', '8:20', '8:29', '8:38',
  // Juz 10 (rukus 151–167)
  '8:45', '8:49', '8:59', '8:65', '8:70', '9:1', '9:7', '9:17', '9:25', '9:30',
  '9:38', '9:43', '9:60', '9:67', '9:73', '9:81', '9:90',
  // Juz 11 (rukus 168–183)
  '9:100', '9:111', '9:119', '9:123', '10:1', '10:11', '10:21', '10:31', '10:41',
  '10:54', '10:61', '10:71', '10:83', '10:93', '10:104', '11:1',
  // Juz 12 (rukus 184–199)
  '11:9', '11:25', '11:36', '11:50', '11:61', '11:69', '11:84', '11:96', '11:110',
  '12:1', '12:7', '12:21', '12:30', '12:36', '12:43', '12:50',
  // Juz 13 (rukus 200–217)
  '12:58', '12:69', '12:80', '12:94', '12:105', '13:1', '13:8', '13:19', '13:27',
  '13:32', '13:38', '14:1', '14:7', '14:13', '14:22', '14:28', '14:35', '14:42',
  // Juz 14 (rukus 218–239)
  '15:1', '15:16', '15:26', '15:45', '15:61', '15:80', '16:1', '16:10', '16:22',
  '16:26', '16:35', '16:41', '16:51', '16:61', '16:66', '16:71', '16:77', '16:84',
  '16:90', '16:101', '16:111', '16:120',
  // Juz 15 (rukus 240–261)
  '17:1', '17:11', '17:23', '17:31', '17:41', '17:53', '17:61', '17:71', '17:78',
  '17:85', '17:94', '17:101', '18:1', '18:13', '18:18', '18:23', '18:32', '18:45',
  '18:50', '18:54', '18:60', '18:71',
  // Juz 16 (rukus 262–277)
  '18:83', '18:102', '19:1', '19:16', '19:41', '19:51', '19:66', '19:83', '20:1',
  '20:25', '20:55', '20:77', '20:90', '20:105', '20:116', '20:129',
  // Juz 17 (rukus 278–294)
  '21:1', '21:11', '21:30', '21:42', '21:51', '21:76', '21:94', '22:1', '22:11',
  '22:23', '22:26', '22:34', '22:39', '22:49', '22:58', '22:65', '22:73',
  // Juz 18 (rukus 295–311)
  '23:1', '23:23', '23:33', '23:51', '23:78', '23:93', '24:1', '24:11', '24:21',
  '24:27', '24:35', '24:41', '24:51', '24:58', '24:62', '25:1', '25:10',
  // Juz 19 (rukus 312–330)
  '25:21', '25:35', '25:45', '25:61', '26:1', '26:10', '26:34', '26:53', '26:70',
  '26:105', '26:123', '26:141', '26:160', '26:176', '26:192', '27:1', '27:15',
  '27:32', '27:45',
  // Juz 20 (rukus 331–346)
  '27:59', '27:67', '27:83', '28:1', '28:14', '28:22', '28:29', '28:43', '28:51',
  '28:61', '28:76', '29:1', '29:14', '29:23', '29:31', '29:45',
  // Juz 21 (rukus 347–364)
  '29:52', '29:64', '30:1', '30:11', '30:20', '30:28', '30:41', '30:54', '31:1',
  '31:12', '31:20', '32:1', '32:12', '32:23', '33:1', '33:9', '33:21', '33:28',
  // Juz 22 (rukus 365–382)
  '33:35', '33:41', '33:53', '33:59', '33:69', '34:1', '34:10', '34:22', '34:31',
  '34:37', '34:46', '35:1', '35:8', '35:15', '35:27', '35:38', '36:1', '36:13',
  // Juz 23 (rukus 383–398)
  '36:33', '36:51', '36:68', '37:1', '37:22', '37:75', '37:114', '37:139', '38:1',
  '38:15', '38:27', '38:41', '38:65', '39:1', '39:10', '39:22',
  // Juz 24 (rukus 399–418)
  '39:32', '39:42', '39:53', '39:64', '39:71', '40:1', '40:10', '40:21', '40:28',
  '40:38', '40:51', '40:61', '40:69', '40:79', '41:1', '41:9', '41:19', '41:26',
  '41:33', '41:45',
  // Juz 25 (rukus 419–437)
  '42:1', '42:10', '42:20', '42:30', '42:44', '43:1', '43:16', '43:26', '43:36',
  '43:46', '43:57', '43:68', '44:1', '44:30', '44:43', '45:1', '45:12', '45:22',
  '45:27',
  // Juz 26 (rukus 438–456)
  '46:1', '46:11', '46:21', '46:27', '47:1', '47:12', '47:20', '47:29', '48:1',
  '48:11', '48:18', '48:27', '49:1', '49:11', '50:1', '50:16', '50:30', '51:1',
  '51:24',
  // Juz 27 (rukus 457–475)
  '51:47', '52:1', '52:29', '53:1', '53:26', '53:33', '54:1', '54:23', '54:41',
  '55:1', '55:26', '55:46', '56:1', '56:39', '56:75', '57:1', '57:11', '57:20',
  '57:26',
  // Juz 28 (rukus 476–495)
  '58:1', '58:7', '58:14', '59:1', '59:11', '59:18', '60:1', '60:7', '61:1', '61:10',
  '62:1', '62:9', '63:1', '63:9', '64:1', '64:11', '65:1', '65:8', '66:1', '66:8',
  // Juz 29 (rukus 496–517)
  '67:1', '67:15', '68:1', '68:34', '69:1', '69:38', '70:1', '70:36', '71:1', '71:21',
  '72:1', '72:20', '73:1', '73:20', '74:1', '74:32', '75:1', '75:31', '76:1', '76:23',
  '77:1', '77:41',
  // Juz 30 (rukus 518–556)
  '78:1', '78:31', '79:1', '79:27', '80:1', '81:1', '82:1', '83:1', '84:1', '85:1',
  '86:1', '87:1', '88:1', '89:1', '90:1', '91:1', '92:1', '93:1', '94:1', '95:1',
  '96:1', '97:1', '98:1', '99:1', '100:1', '101:1', '102:1', '103:1', '104:1',
  '105:1', '106:1', '107:1', '108:1', '109:1', '110:1', '111:1', '112:1', '113:1',
  '114:1',
]);

const parseRef = (ref) => {
  const [surah, ayah] = ref.split(':').map(Number);
  return { surah, ayah };
};

// 0-based global ayah offset of each surah's first ayah.
const SURAH_OFFSETS = (() => {
  const offsets = [];
  let next = 0;
  SURAH_AYAH_COUNTS.forEach((count) => {
    offsets.push(next);
    next += count;
  });
  return Object.freeze(offsets);
})();

export const TOTAL_AYAHS = SURAH_AYAH_COUNTS.reduce((sum, count) => sum + count, 0);

const globalAyah = ({ surah, ayah }) => SURAH_OFFSETS[surah - 1] + ayah; // 1-based

const refForGlobalAyah = (global) => {
  for (let surah = SURAH_AYAH_COUNTS.length; surah >= 1; surah -= 1) {
    if (global > SURAH_OFFSETS[surah - 1]) {
      return { surah, ayah: global - SURAH_OFFSETS[surah - 1] };
    }
  }
  return null;
};

/**
 * Exact portion of one ruku lesson: { overall, startSurah, startAyah,
 * endSurah, endAyah, ayahCount } or null for an invalid ruku.
 * e.g. ruku 88 -> Surah 5:12 to 5:19, 8 ayahs.
 */
export const rukuAyahRange = (overall) => {
  const loc = juzForRuku(overall);
  if (!loc) {
    return null;
  }
  const start = parseRef(RUKU_STARTS[loc.overall - 1]);
  const startGlobal = globalAyah(start);
  const endGlobal = loc.overall < TOTAL_RUKUS
    ? globalAyah(parseRef(RUKU_STARTS[loc.overall])) - 1
    : TOTAL_AYAHS;
  const end = refForGlobalAyah(endGlobal);
  return {
    overall: loc.overall,
    startSurah: start.surah,
    startAyah: start.ayah,
    endSurah: end.surah,
    endAyah: end.ayah,
    ayahCount: endGlobal - startGlobal + 1,
  };
};

/** Short exact range, e.g. "Surah 5:12–5:19 · 8 ayahs" ('' if invalid). */
export const rukuRangeLabel = (overall) => {
  const range = rukuAyahRange(overall);
  if (!range) {
    return '';
  }
  return `Surah ${range.startSurah}:${range.startAyah}–${range.endSurah}:${range.endAyah}`
    + ` · ${range.ayahCount} ayahs`;
};

/**
 * Repeat marks that same ruku again (stay on it, count goes up);
 * Complete marks it done and moves to the next ruku. Neither is
 * sequence-locked: any valid ruku can be repeated/completed.
 */
export const canRepeatRuku = (overall) => {
  const ruku = toInteger(overall);
  return ruku !== null && ruku >= 1 && ruku <= TOTAL_RUKUS;
};

/** Surah:ayah span of each juz (standard Madina mushaf division). */
export const JUZ_AYAH_RANGES = Object.freeze([
  '1:1–2:141', '2:142–2:252', '2:253–3:92', '3:93–4:23', '4:24–4:147',
  '4:148–5:81', '5:82–6:110', '6:111–7:87', '7:88–8:40', '8:41–9:92',
  '9:93–11:5', '11:6–12:52', '12:53–14:52', '15:1–16:128', '17:1–18:74',
  '18:75–20:135', '21:1–22:78', '23:1–25:20', '25:21–27:55', '27:56–29:45',
  '29:46–33:30', '33:31–36:27', '36:28–39:31', '39:32–41:46', '41:47–45:37',
  '46:1–51:30', '51:31–57:29', '58:1–66:12', '67:1–77:50', '78:1–114:6',
]);

/** 'completed' | 'current' | 'upcoming' for one overall ruku number.
 * Accepts a completed count, an array/Set of completed ruku numbers,
 * or a summary object. Label only — upcoming rukus are not locked. */
export const rukuState = (overall, completedInfo) => {
  const ruku = toInteger(overall);
  if (ruku === null || ruku < 1 || ruku > TOTAL_RUKUS) return 'upcoming';
  const numbers = Array.isArray(completedInfo) || completedInfo instanceof Set
    ? [...completedInfo]
    : Array.isArray(completedInfo?.completedRukuNumbers)
      ? completedInfo.completedRukuNumbers
      : null;
  if (numbers) {
    const done = new Set(numbers.map(Number));
    if (done.has(ruku)) return 'completed';
    for (let n = 1; n <= TOTAL_RUKUS; n += 1) {
      if (!done.has(n)) return ruku === n ? 'current' : 'upcoming';
    }
    return 'completed';
  }
  const completed = Math.max(0, Math.min(TOTAL_RUKUS,
    Number(completedInfo?.completedRukus ?? completedInfo) || 0));
  if (ruku <= completed) return 'completed';
  return ruku === completed + 1 ? 'current' : 'upcoming';
};

/**
 * Lesson portion — exact portion text for a ruku lesson detail:
 * the ruku's own Surah:Ayah start-end (Tanzil, see RUKU_STARTS),
 * with the juz span kept as context.
 */
export const portionLabel = (overall) => {
  const loc = juzForRuku(overall);
  const range = rukuAyahRange(overall);
  if (!loc || !range) return '';
  return `This lesson covers Ruku ${loc.rukuInJuz} of Juz ${loc.juz} `
    + `(overall Ruku ${loc.overall} of ${TOTAL_RUKUS}). `
    + `Portion: Surah ${range.startSurah}:${range.startAyah} to `
    + `${range.endSurah}:${range.endAyah} — ${range.ayahCount} ayahs in total. `
    + `Juz ${loc.juz} spans Surah ${JUZ_AYAH_RANGES[loc.juz - 1]} with ${loc.rukusInJuz} rukus.`;
};
