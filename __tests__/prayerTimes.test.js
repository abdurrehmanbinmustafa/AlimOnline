const {
  getPakistanDate,
  getPrayerHourSlots,
  getPrayerHourSlotsByWeekday,
} = require('../src/utils/prayerTimes');

describe('Pakistan prayer-time slots', () => {
  it('uses the Karachi calculation method and blocks the hour containing each prayer', () => {
    const slots = getPrayerHourSlots(
      { latitude: 24.8607, longitude: 67.0011 },
      new Date(2026, 11, 5),
    );

    expect(slots).toEqual({
      Fajr: '05:00',
      Dhuhr: '12:00',
      Asr: '16:00',
      Maghrib: '17:00',
      Isha: '19:00',
    });
  });

  it('rolls the date over according to Pakistan Standard Time', () => {
    const pakistanDate = getPakistanDate(new Date('2026-12-04T20:00:00.000Z'));

    expect([
      pakistanDate.getFullYear(),
      pakistanDate.getMonth(),
      pakistanDate.getDate(),
    ]).toEqual([2026, 11, 5]);
  });

  it('calculates blocked prayer hours for all seven weekly days', () => {
    const slotsByDay = getPrayerHourSlotsByWeekday(
      { latitude: 24.8607, longitude: 67.0011 },
      new Date(2026, 11, 5),
    );

    expect(Object.keys(slotsByDay)).toHaveLength(7);
    expect(slotsByDay.fri).toEqual({
      Fajr: '05:00',
      Dhuhr: '12:00',
      Asr: '16:00',
      Maghrib: '17:00',
      Isha: '19:00',
    });
  });
});
