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

  data.forEach(item => {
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

export const transformGridToApiFormat = (availability, blockedPrayerHours = {}) => {
  const result = [];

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
