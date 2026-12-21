const DAYS = [
  ['mon', 'Monday'],
  ['tue', 'Tuesday'],
  ['wed', 'Wednesday'],
  ['thu', 'Thursday'],
  ['fri', 'Friday'],
  ['sat', 'Saturday'],
  ['sun', 'Sunday'],
];

export const AVAILABILITY_INTERVAL_MINUTES = 60;

export const AVAILABILITY_TIME_SLOTS = Array.from(
  { length: (24 * 60) / AVAILABILITY_INTERVAL_MINUTES },
  (_, index) => {
    const totalMinutes = index * AVAILABILITY_INTERVAL_MINUTES;
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(
      2,
      '0',
    )}`;
  },
);

export const createEmptyAvailability = () =>
  Object.fromEntries(
    DAYS.map(([key]) => [key, { startTime: '', endTime: '', times: {} }]),
  );

const toMinutes = value => {
  if (typeof value !== 'string') return null;
  const [hours, minutes] = value.split(':').map(Number);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
};

const formatTime = minutes => {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(remainingMinutes).padStart(
    2,
    '0',
  )}:00`;
};

export const transformAvailabilityListToGrid = data => {
  const grid = createEmptyAvailability();
  if (!Array.isArray(data)) return grid;

  data.forEach(item => {
    if (!item || typeof item !== 'object') return;
    const dayKey = String(item.availableDay || item.day || item.dayKey || '')
      .toLowerCase()
      .substring(0, 3);
    const start = toMinutes(String(item.startTime || '').substring(0, 5));
    const end = toMinutes(String(item.endTime || '').substring(0, 5));

    if (!grid[dayKey] || start === null || end === null || end <= start) return;

    AVAILABILITY_TIME_SLOTS.forEach(slot => {
      const slotStart = toMinutes(slot);
      if (slotStart >= start && slotStart < end) {
        grid[dayKey].times[slot] = true;
      }
    });
  });

  return grid;
};

// Ranges sent to the API must have end after start and must not overlap
// within a day. The grid cannot produce overlaps, but validate anyway so a
// malformed grid can never save a broken schedule.
export const validateAvailabilityRanges = ranges => {
  if (!Array.isArray(ranges)) return 'Availability data is invalid.';
  const byDay = {};
  for (const range of ranges) {
    const start = toMinutes(String(range?.startTime || '').substring(0, 5));
    // 23:59:59 is how the final 23:00 block is stored.
    const end = range?.endTime === '23:59:59'
      ? 24 * 60
      : toMinutes(String(range?.endTime || '').substring(0, 5));
    if (!range?.day || start === null || end === null) {
      return 'Availability data is invalid.';
    }
    if (end <= start) {
      return `Availability for ${range.day} must end after it starts.`;
    }
    const dayRanges = (byDay[range.day] = byDay[range.day] || []);
    if (dayRanges.some(([s, e]) => start < e && s < end)) {
      return `Availability for ${range.day} has overlapping time ranges.`;
    }
    dayRanges.push([start, end]);
  }
  return '';
};

export const transformGridToApiFormat = (availability, blockedPrayerHours = {}) => {
  const result = [];
  if (!availability || typeof availability !== 'object') return result;

  DAYS.forEach(([dayKey, dayName]) => {
    const selectedMinutes = AVAILABILITY_TIME_SLOTS.filter(
      slot =>
        availability[dayKey]?.times?.[slot] &&
        !Object.values(blockedPrayerHours[dayKey] || {}).includes(slot),
    ).map(toMinutes);

    if (selectedMinutes.length === 0) return;

    let rangeStart = selectedMinutes[0];
    let previousSlot = selectedMinutes[0];

    const addRange = (start, end) => {
      result.push({
        day: dayName,
        startTime: formatTime(start),
        endTime: end === 24 * 60 ? '23:59:59' : formatTime(end),
      });
    };

    selectedMinutes.slice(1).forEach(slotStart => {
      if (slotStart !== previousSlot + AVAILABILITY_INTERVAL_MINUTES) {
        addRange(rangeStart, previousSlot + AVAILABILITY_INTERVAL_MINUTES);
        rangeStart = slotStart;
      }
      previousSlot = slotStart;
    });

    addRange(rangeStart, previousSlot + AVAILABILITY_INTERVAL_MINUTES);
  });

  return result;
};
