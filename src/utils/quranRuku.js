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
 *     estimatedCalendarDaysRemaining, expectedCompletionDate }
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
  const isComplete = Boolean(raw.isComplete) || completedRukus >= totalRukus;
  const nextOverall = isComplete ? null : completedRukus + 1;
  const located = juzForRuku(raw.currentRukuOverall) && !isComplete
    ? juzForRuku(raw.currentRukuOverall)
    : juzForRuku(nextOverall);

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

/** Surah:ayah span of each juz (standard Madina mushaf division). */
export const JUZ_AYAH_RANGES = Object.freeze([
  '1:1–2:141', '2:142–2:252', '2:253–3:92', '3:93–4:23', '4:24–4:147',
  '4:148–5:81', '5:82–6:110', '6:111–7:87', '7:88–8:40', '8:41–9:92',
  '9:93–11:5', '11:6–12:52', '12:53–14:52', '15:1–16:128', '17:1–18:74',
  '18:75–20:135', '21:1–22:78', '23:1–25:20', '25:21–27:55', '27:56–29:45',
  '29:46–33:30', '33:31–36:27', '36:28–39:31', '39:32–41:46', '41:47–45:37',
  '46:1–51:30', '51:31–57:29', '58:1–66:12', '67:1–77:50', '78:1–114:6',
]);

/** 'completed' | 'current' | 'upcoming' for one overall ruku number. */
export const rukuState = (overall, completedRukus) => {
  const ruku = toInteger(overall);
  if (ruku === null || ruku < 1 || ruku > TOTAL_RUKUS) return 'upcoming';
  const completed = Math.max(0, Math.min(TOTAL_RUKUS, Number(completedRukus) || 0));
  if (ruku <= completed) return 'completed';
  return ruku === completed + 1 ? 'current' : 'upcoming';
};

/**
 * Kitna parhna hai — portion text for a ruku lesson detail.
 * Per-ruku ayah ranges are not asserted; the juz span is standard.
 */
export const portionLabel = (overall) => {
  const loc = juzForRuku(overall);
  if (!loc) return '';
  return `Is lesson mein Juz ${loc.juz} ka Ruku ${loc.rukuInJuz} parhna hai `
    + `(overall Ruku ${loc.overall} of ${TOTAL_RUKUS}). `
    + `Juz ${loc.juz} ka hissa: Surah ${JUZ_AYAH_RANGES[loc.juz - 1]}, kul ${loc.rukusInJuz} ruku.`;
};
