import {
  CalculationMethod,
  Coordinates,
  Madhab,
  PrayerTimes,
} from 'adhan';

const PAKISTAN_UTC_OFFSET_HOURS = 5;
const PAKISTAN_UTC_OFFSET_MS = PAKISTAN_UTC_OFFSET_HOURS * 60 * 60 * 1000;
const WEEKDAYS = [
  ['sun', 0],
  ['mon', 1],
  ['tue', 2],
  ['wed', 3],
  ['thu', 4],
  ['fri', 5],
  ['sat', 6],
];

export const getPakistanDate = (instant = new Date()) => {
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) {
    throw new Error('A valid date is required to calculate prayer times.');
  }

  const pakistanInstant = new Date(instant.getTime() + PAKISTAN_UTC_OFFSET_MS);
  return new Date(
    pakistanInstant.getUTCFullYear(),
    pakistanInstant.getUTCMonth(),
    pakistanInstant.getUTCDate(),
  );
};

export const getPrayerHourSlots = (coordinates, date) => {
  const latitude = Number(coordinates?.latitude);
  const longitude = Number(coordinates?.longitude);
  if (
    !Number.isFinite(latitude)
    || !Number.isFinite(longitude)
    || latitude < -90
    || latitude > 90
    || longitude < -180
    || longitude > 180
    || !(date instanceof Date)
    || !Number.isFinite(date.getTime())
  ) {
    throw new Error('A valid Alim location and date are required for prayer times.');
  }

  const calculationParameters = CalculationMethod.Karachi();
  calculationParameters.madhab = Madhab.Hanafi;
  const prayerTimes = new PrayerTimes(
    new Coordinates(latitude, longitude, PAKISTAN_UTC_OFFSET_HOURS),
    new Date(date.getFullYear(), date.getMonth(), date.getDate()),
    calculationParameters,
  );

  const prayers = [
    ['Fajr', prayerTimes.fajr],
    ['Dhuhr', prayerTimes.dhuhr],
    ['Asr', prayerTimes.asr],
    ['Maghrib', prayerTimes.maghrib],
    ['Isha', prayerTimes.isha],
  ];

  return Object.fromEntries(prayers.map(([name, time]) => {
    if (!(time instanceof Date) || !Number.isFinite(time.getTime())) {
      throw new Error(`Could not calculate ${name} prayer time for this location.`);
    }

    const pakistanTime = new Date(time.getTime() + PAKISTAN_UTC_OFFSET_MS);
    return [
      name,
      `${String(pakistanTime.getUTCHours()).padStart(2, '0')}:00`,
    ];
  }));
};

export const getPrayerHourSlotsByWeekday = (
  coordinates,
  instant = new Date(),
) => {
  const pakistanDate = getPakistanDate(instant);

  return Object.fromEntries(WEEKDAYS.map(([dayKey, dayNumber]) => {
    const dayOffset = (dayNumber - pakistanDate.getDay() + 7) % 7;
    const date = new Date(
      pakistanDate.getFullYear(),
      pakistanDate.getMonth(),
      pakistanDate.getDate() + dayOffset,
    );
    return [dayKey, getPrayerHourSlots(coordinates, date)];
  }));
};
