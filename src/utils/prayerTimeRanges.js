// Alim-selected namaz (prayer) time ranges.
//
// Shape used across the API and the app:
//   {
//     fajr: { start: '05:00:00', end: '06:00:00' } | null,
//     zuhr: ... | null,
//     asr: ... | null,
//     maghrib: ... | null,
//     isha: ... | null,
//   }
//
// A range is the time the Alim is busy with namaz: it is auto-marked
// "Namaz time — not available" in availability and services cannot be
// booked then. Ranges are same-day only (start must be before end) and
// must not overlap each other; touching ranges (one ends exactly when
// the next starts) are allowed.

export const PRAYERS = [
  { key: 'fajr', label: 'Fajr' },
  { key: 'zuhr', label: 'Zuhr' },
  { key: 'jummah', label: 'Jummah (Friday)' },
  { key: 'asr', label: 'Asr' },
  { key: 'maghrib', label: 'Maghrib' },
  { key: 'isha', label: 'Isha' },
];

const pad2 = value => String(value).padStart(2, '0');

// Accepts "HH:mm", "HH:mm:ss", "h:mm AM" / "01:00 PM" (any case), or a
// { hours, minutes } object. Returns minutes since midnight, or null
// when the value is empty/invalid.
export const parseTimeToMinutes = value => {
  if (value && typeof value === 'object') {
    const hours = Number(value.hours);
    const minutes = Number(value.minutes);
    if (
      Number.isInteger(hours) &&
      Number.isInteger(minutes) &&
      hours >= 0 &&
      hours <= 23 &&
      minutes >= 0 &&
      minutes <= 59
    ) {
      return hours * 60 + minutes;
    }
    return null;
  }
  if (typeof value !== 'string') return null;
  const match = value
    .trim()
    .match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?$/);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = match[3] === undefined ? 0 : Number(match[3]);
  const modifier = match[4]?.toUpperCase();
  if (minutes > 59 || seconds > 59) return null;
  if (modifier) {
    if (hours < 1 || hours > 12) return null;
    if (hours === 12) hours = 0;
    if (modifier === 'PM') hours += 12;
  } else if (hours > 23) {
    return null;
  }
  return hours * 60 + minutes;
};

// Minutes since midnight -> "HH:mm:ss" (the API shape).
export const minutesToTimeString = minutes => {
  if (!Number.isFinite(minutes) || minutes < 0 || minutes >= 24 * 60) {
    return null;
  }
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}:00`;
};

// Any accepted time value -> canonical "HH:mm:ss", or null.
export const normalizeTimeString = value =>
  minutesToTimeString(parseTimeToMinutes(value));

// Any accepted time value -> 24-hour "HH:mm" (e.g. for the nearby
// search `time` query param), or null when unparseable.
export const to24HourTime = value => {
  const minutes = parseTimeToMinutes(value);
  if (minutes === null) return null;
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
};

// Any accepted time value -> "5:00 AM" for display, or '' when unset.
export const formatTime12Hour = value => {
  const minutes = parseTimeToMinutes(value);
  if (minutes === null) return '';
  const hours24 = Math.floor(minutes / 60);
  const modifier = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${pad2(minutes % 60)} ${modifier}`;
};

export const emptyPrayerTimes = () =>
  Object.fromEntries(PRAYERS.map(({ key }) => [key, null]));

// Canonical prayerTimes object with all five keys. Unset prayers are
// null. A half-filled range is preserved as { start, end: null } (or
// vice versa) so validatePrayerTimes can report it instead of silently
// dropping what the Alim picked; invalid strings are kept as-is for the
// same reason.
export const normalizePrayerTimes = prayerTimes => {
  const normalized = emptyPrayerTimes();
  if (!prayerTimes || typeof prayerTimes !== 'object') return normalized;
  PRAYERS.forEach(({ key }) => {
    const range = prayerTimes[key];
    if (!range || typeof range !== 'object') return;
    const start = range.start ? normalizeTimeString(range.start) ?? range.start : null;
    const end = range.end ? normalizeTimeString(range.end) ?? range.end : null;
    if (start === null && end === null) return;
    normalized[key] = { start, end };
  });
  return normalized;
};

export const hasAnyPrayerTime = prayerTimes => {
  const normalized = normalizePrayerTimes(prayerTimes);
  return PRAYERS.some(({ key }) => normalized[key]?.start && normalized[key]?.end);
};

// Returns '' when valid, otherwise a clear message for the Alim.
// Rules: both From and To or neither, start before end, and no overlap
// between prayers.
export const validatePrayerTimes = prayerTimes => {
  if (prayerTimes === null || prayerTimes === undefined) return '';
  if (typeof prayerTimes !== 'object') return 'Namaz times are invalid.';
  const normalized = normalizePrayerTimes(prayerTimes);
  const ranges = [];
  for (const { key, label } of PRAYERS) {
    const range = normalized[key];
    if (!range) continue;
    if (!range.start || !range.end) {
      return `Select both From and To times for ${label}, or clear it.`;
    }
    const start = parseTimeToMinutes(range.start);
    const end = parseTimeToMinutes(range.end);
    if (start === null || end === null) {
      return `${label} namaz time is invalid. Please select it again.`;
    }
    if (end <= start) {
      return `${label} namaz time must end after it starts.`;
    }
    ranges.push({ key, label, start, end });
  }
  for (let i = 0; i < ranges.length; i += 1) {
    for (let j = i + 1; j < ranges.length; j += 1) {
      const a = ranges[i];
      const b = ranges[j];
      const jummahZuhrPair =
        (a.key === 'jummah' && b.key === 'zuhr') ||
        (a.key === 'zuhr' && b.key === 'jummah');
      if (!jummahZuhrPair && a.start < b.end && b.start < a.end) {
        return `${a.label} and ${b.label} namaz times overlap. Adjust them so they do not overlap.`;
      }
    }
  }
  return '';
};

// dayOfWeek: 0=Sunday..5=Friday..6=Saturday, or a Date / date string.
// Jummah only applies on Friday; with no day given it is excluded so a
// Jummah range never blocks other days by accident.
export const resolveDayOfWeek = day => {
  if (day === null || day === undefined) return null;
  if (typeof day === 'number') return day >= 0 && day <= 6 ? day : null;
  const date = day instanceof Date ? day : new Date(`${String(day).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? null : date.getDay();
};

const completeRanges = (prayerTimes, day) => {
  const dayOfWeek = resolveDayOfWeek(day);
  const normalized = normalizePrayerTimes(prayerTimes);
  return PRAYERS.filter(({ key }) => key !== 'jummah' || dayOfWeek === 5).map(({ key, label }) => {
    const range = normalized[key];
    if (!range?.start || !range?.end) return null;
    const start = parseTimeToMinutes(range.start);
    const end = parseTimeToMinutes(range.end);
    if (start === null || end === null || end <= start) return null;
    return { key, label, start: range.start, end: range.end, startMinutes: start, endMinutes: end };
  }).filter(Boolean);
};

// The prayer whose range contains the given time ("HH:mm" or
// "01:00 PM"), as { key, label, start, end }, or null. The exact end
// time is available again (start <= time < end).
export const prayerAtTime = (prayerTimes, time, day) => {
  const minutes = parseTimeToMinutes(time);
  if (minutes === null) return null;
  const match = completeRanges(prayerTimes, day).find(
    range => minutes >= range.startMinutes && minutes < range.endMinutes,
  );
  if (!match) return null;
  const { key, label, start, end } = match;
  return { key, label, start, end };
};

// The prayer overlapping an availability slot that starts at slotStart
// ("HH:mm") and lasts slotMinutes, as { key, label, start, end }, or
// null. Any overlap blocks the whole slot: e.g. Fajr 04:30-05:30
// blocks both the 04:00 and 05:00 one-hour slots, while Fajr
// 05:00-06:00 blocks only 05:00.
export const slotOverlapsPrayer = (prayerTimes, slotStart, slotMinutes = 60, day) => {
  const start = parseTimeToMinutes(slotStart);
  if (start === null || !Number.isFinite(slotMinutes) || slotMinutes <= 0) {
    return null;
  }
  const end = start + slotMinutes;
  const match = completeRanges(prayerTimes, day).find(
    range => start < range.endMinutes && range.startMinutes < end,
  );
  if (!match) return null;
  const { key, label, start: rangeStart, end: rangeEnd } = match;
  return { key, label, start: rangeStart, end: rangeEnd };
};

// Map of availability slot -> blocking prayer ({ key, label, start,
// end }) for every slot a namaz range overlaps, e.g.
// { '05:00': { key: 'fajr', label: 'Fajr', ... } }. Slots with no
// namaz overlap are absent, so callers can treat presence in the map
// as "blocked — cannot be selected". Unset/half-filled prayers block
// nothing.
export const blockedSlotsForPrayerTimes = (prayerTimes, slots, day) => {
  const blocked = {};
  if (!Array.isArray(slots)) return blocked;
  slots.forEach(slot => {
    const prayer = slotOverlapsPrayer(prayerTimes, slot, 60, day);
    if (prayer) blocked[slot] = prayer;
  });
  return blocked;
};

// "5:00 AM – 6:00 AM" for a complete range, '' otherwise.
export const formatPrayerRange = range => {
  if (!range?.start || !range?.end) return '';
  const start = formatTime12Hour(range.start);
  const end = formatTime12Hour(range.end);
  return start && end ? `${start} – ${end}` : '';
};
