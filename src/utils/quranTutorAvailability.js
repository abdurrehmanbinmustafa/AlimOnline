const DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const normalizeDay = (value) => {
  const dayPrefix = String(value || '').trim().toLowerCase().slice(0, 3);
  return DAYS.find((day) => day.toLowerCase().slice(0, 3) === dayPrefix) || '';
};

const normalizeTime = (value) => {
  const match = String(value || '').match(/^(\d{1,2}):(\d{2})/);
  if (!match) return '';

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return '';

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
};

const toMinutes = (value) => {
  const time = normalizeTime(value);
  if (!time) return null;
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

export const normalizeAvailability = (slots = []) =>
  (Array.isArray(slots) ? slots : [])
    .filter((slot) => slot && typeof slot === 'object')
    .map((slot) => ({
      day: normalizeDay(slot.day || slot.availableDay),
      startTime: normalizeTime(slot.startTime),
      endTime: normalizeTime(slot.endTime),
    }))
    // Drop empty/invalid ranges (end at or before start can never match).
    .filter((slot) => slot.day && slot.startTime && slot.endTime
      && toMinutes(slot.endTime) > toMinutes(slot.startTime));

export const findBookingSlots = (
  availability,
  requestedDays,
  preferredMinutes,
  includeOtherTimes,
) => {
  const safeAvailability = Array.isArray(availability) ? availability : [];
  const daySet = new Set(
    (Array.isArray(requestedDays) ? requestedDays : []).map(normalizeDay),
  );
  const preferred = Number(preferredMinutes);
  const matchingSlot = safeAvailability.find((slot) => {
    const start = toMinutes(slot.startTime);
    const end = toMinutes(slot.endTime);
    return daySet.has(slot.day)
      && start !== null
      && end !== null
      && end > start
      && Number.isFinite(preferred)
      && preferred >= start
      && preferred < end;
  }) || null;

  const alternateSlot = safeAvailability.find((slot) => daySet.has(slot.day))
    || safeAvailability[0]
    || null;

  return {
    matchingSlot,
    bookingSlot: matchingSlot || (includeOtherTimes ? alternateSlot : null),
  };
};
