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
  slots.map((slot) => ({
    day: normalizeDay(slot.day || slot.availableDay),
    startTime: normalizeTime(slot.startTime),
    endTime: normalizeTime(slot.endTime),
  })).filter((slot) => slot.day && slot.startTime && slot.endTime);

export const findBookingSlots = (
  availability,
  requestedDays,
  preferredMinutes,
  includeOtherTimes,
) => {
  const daySet = new Set(requestedDays.map(normalizeDay));
  const matchingSlot = availability.find((slot) => {
    const start = toMinutes(slot.startTime);
    const end = toMinutes(slot.endTime);
    return daySet.has(slot.day)
      && start !== null
      && end !== null
      && preferredMinutes >= start
      && preferredMinutes < end;
  }) || null;

  const alternateSlot = availability.find((slot) => daySet.has(slot.day))
    || availability[0]
    || null;

  return {
    matchingSlot,
    bookingSlot: matchingSlot || (includeOtherTimes ? alternateSlot : null),
  };
};
