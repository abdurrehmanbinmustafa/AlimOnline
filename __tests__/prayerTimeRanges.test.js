const {
  PRAYERS,
  normalizePrayerTimes,
  validatePrayerTimes,
  hasAnyPrayerTime,
  prayerAtTime,
  slotOverlapsPrayer,
  blockedSlotsForPrayerTimes,
  to24HourTime,
  formatTime12Hour,
  formatPrayerRange,
} = require('../src/utils/prayerTimeRanges');

const sample = {
  fajr: { start: '05:00:00', end: '06:00:00' },
  zuhr: { start: '13:00:00', end: '14:00:00' },
  asr: null,
  maghrib: { start: '18:30:00', end: '19:15:00' },
  isha: null,
};

describe('prayer time ranges', () => {
  it('lists the five prayers plus Jummah in order', () => {
    expect(PRAYERS.map(prayer => prayer.key)).toEqual([
      'fajr',
      'zuhr',
      'jummah',
      'asr',
      'maghrib',
      'isha',
    ]);
    expect(PRAYERS.map(prayer => prayer.label)).toEqual([
      'Fajr',
      'Zuhr',
      'Jummah (Friday)',
      'Asr',
      'Maghrib',
      'Isha',
    ]);
  });

  it('normalizes to all prayer keys including Jummah with canonical times and nulls', () => {
    expect(normalizePrayerTimes({ fajr: { start: '5:00', end: '06:00' } })).toEqual({
      fajr: { start: '05:00:00', end: '06:00:00' },
      zuhr: null,
      jummah: null,
      asr: null,
      maghrib: null,
      isha: null,
    });
    expect(normalizePrayerTimes(null)).toEqual({
      fajr: null,
      zuhr: null,
      jummah: null,
      asr: null,
      maghrib: null,
      isha: null,
    });
    expect(normalizePrayerTimes(undefined).isha).toBeNull();
  });

  it('keeps a half-filled range so validation can report it', () => {
    expect(normalizePrayerTimes({ asr: { start: '16:00:00' } }).asr).toEqual({
      start: '16:00:00',
      end: null,
    });
  });

  it('accepts unset and valid non-overlapping ranges', () => {
    expect(validatePrayerTimes(null)).toBe('');
    expect(validatePrayerTimes({})).toBe('');
    expect(validatePrayerTimes(sample)).toBe('');
    // Touching ranges (end == next start) do not overlap.
    expect(
      validatePrayerTimes({
        fajr: { start: '05:00:00', end: '06:00:00' },
        zuhr: { start: '06:00:00', end: '07:00:00' },
      }),
    ).toBe('');
  });

  it('rejects half-filled, reversed and invalid ranges with clear messages', () => {
    expect(validatePrayerTimes({ fajr: { start: '05:00:00' } })).toMatch(
      /both From and To times for Fajr/,
    );
    expect(validatePrayerTimes({ isha: { end: '21:00:00' } })).toMatch(
      /both From and To times for Isha/,
    );
    expect(
      validatePrayerTimes({ zuhr: { start: '14:00:00', end: '13:00:00' } }),
    ).toMatch(/Zuhr namaz time must end after it starts/);
    expect(
      validatePrayerTimes({ zuhr: { start: '13:00:00', end: '13:00:00' } }),
    ).toMatch(/must end after it starts/);
    expect(
      validatePrayerTimes({ asr: { start: '25:00', end: '26:00' } }),
    ).toMatch(/Asr namaz time is invalid/);
  });

  it('rejects overlapping prayers, including full containment', () => {
    expect(
      validatePrayerTimes({
        fajr: { start: '05:00:00', end: '06:30:00' },
        zuhr: { start: '06:00:00', end: '07:00:00' },
      }),
    ).toMatch(/Fajr and Zuhr namaz times overlap/);
    // One range completely inside another still overlaps.
    expect(
      validatePrayerTimes({
        maghrib: { start: '18:00:00', end: '20:00:00' },
        isha: { start: '19:00:00', end: '19:30:00' },
      }),
    ).toMatch(/Maghrib and Isha namaz times overlap/);
  });

  it('detects whether any namaz time is set', () => {
    expect(hasAnyPrayerTime(null)).toBe(false);
    expect(hasAnyPrayerTime({ fajr: { start: '05:00:00' } })).toBe(false);
    expect(hasAnyPrayerTime(sample)).toBe(true);
  });

  it('finds the prayer containing a time, start inclusive, end exclusive', () => {
    expect(prayerAtTime(sample, '05:00')).toEqual({
      key: 'fajr',
      label: 'Fajr',
      start: '05:00:00',
      end: '06:00:00',
    });
    expect(prayerAtTime(sample, '05:59')).toMatchObject({ key: 'fajr' });
    expect(prayerAtTime(sample, '06:00')).toBeNull();
    expect(prayerAtTime(sample, '04:59')).toBeNull();
    expect(prayerAtTime(sample, '12:00')).toBeNull();
  });

  it('understands 12-hour booking times', () => {
    expect(prayerAtTime(sample, '01:00 PM')).toMatchObject({ key: 'zuhr' });
    expect(prayerAtTime(sample, '1:30 pm')).toMatchObject({ key: 'zuhr' });
    expect(prayerAtTime(sample, '02:00 PM')).toBeNull();
    expect(prayerAtTime(sample, '06:45 PM')).toMatchObject({ key: 'maghrib' });
    expect(prayerAtTime(sample, '12:00 AM')).toBeNull();
    expect(prayerAtTime(null, '05:30')).toBeNull();
    expect(prayerAtTime(sample, 'not a time')).toBeNull();
  });

  it('blocks every hourly slot a range overlaps, even partially', () => {
    // Exact hour: only that slot.
    expect(slotOverlapsPrayer(sample, '05:00')).toMatchObject({ key: 'fajr' });
    expect(slotOverlapsPrayer(sample, '04:00')).toBeNull();
    expect(slotOverlapsPrayer(sample, '06:00')).toBeNull();
    // Maghrib 18:30-19:15 overlaps both the 18:00 and 19:00 slots.
    expect(slotOverlapsPrayer(sample, '18:00')).toMatchObject({ key: 'maghrib' });
    expect(slotOverlapsPrayer(sample, '19:00')).toMatchObject({ key: 'maghrib' });
    expect(slotOverlapsPrayer(sample, '20:00')).toBeNull();
    // A range inside one slot blocks that slot only.
    const inside = { asr: { start: '16:15:00', end: '16:45:00' } };
    expect(slotOverlapsPrayer(inside, '16:00')).toMatchObject({ key: 'asr' });
    expect(slotOverlapsPrayer(inside, '15:00')).toBeNull();
    expect(slotOverlapsPrayer(inside, '17:00')).toBeNull();
    // A range covering whole slots blocks each covered slot.
    const covering = { isha: { start: '19:30:00', end: '21:30:00' } };
    expect(slotOverlapsPrayer(covering, '19:00')).toMatchObject({ key: 'isha' });
    expect(slotOverlapsPrayer(covering, '20:00')).toMatchObject({ key: 'isha' });
    expect(slotOverlapsPrayer(covering, '21:00')).toMatchObject({ key: 'isha' });
    expect(slotOverlapsPrayer(covering, '22:00')).toBeNull();
    expect(slotOverlapsPrayer(null, '05:00')).toBeNull();
  });

  it('maps every blocked availability slot to its prayer', () => {
    const slots = Array.from({ length: 24 }, (_, hour) =>
      `${String(hour).padStart(2, '0')}:00`,
    );
    const blocked = blockedSlotsForPrayerTimes(sample, slots);
    // Exact ranges block only their own slot.
    expect(blocked['05:00']).toMatchObject({ key: 'fajr', label: 'Fajr' });
    expect(blocked['13:00']).toMatchObject({ key: 'zuhr', label: 'Zuhr' });
    // Maghrib 18:30-19:15 partially overlaps both hourly slots.
    expect(blocked['18:00']).toMatchObject({ key: 'maghrib' });
    expect(blocked['19:00']).toMatchObject({ key: 'maghrib' });
    // Free slots are absent from the map.
    expect(Object.keys(blocked).sort()).toEqual([
      '05:00',
      '13:00',
      '18:00',
      '19:00',
    ]);
    expect(blocked['09:00']).toBeUndefined();
    expect(blocked['06:00']).toBeUndefined();
  });

  it('blocks both slots a partial-hour namaz range touches', () => {
    const blocked = blockedSlotsForPrayerTimes(
      { asr: { start: '16:30:00', end: '17:30:00' } },
      ['15:00', '16:00', '17:00', '18:00'],
    );
    expect(Object.keys(blocked).sort()).toEqual(['16:00', '17:00']);
    expect(blocked['16:00']).toMatchObject({ key: 'asr', label: 'Asr' });
    expect(blocked['17:00']).toMatchObject({ key: 'asr', label: 'Asr' });
  });

  it('blocks nothing when namaz times are unset or half-filled', () => {
    const slots = ['05:00', '13:00', '20:00'];
    expect(blockedSlotsForPrayerTimes(null, slots)).toEqual({});
    expect(blockedSlotsForPrayerTimes({}, slots)).toEqual({});
    expect(
      blockedSlotsForPrayerTimes({ fajr: { start: '05:00:00' } }, slots),
    ).toEqual({});
    expect(blockedSlotsForPrayerTimes(sample, [])).toEqual({});
    expect(blockedSlotsForPrayerTimes(sample, null)).toEqual({});
  });

  it('converts booking times to 24-hour HH:mm', () => {
    expect(to24HourTime('01:00 PM')).toBe('13:00');
    expect(to24HourTime('12:00 PM')).toBe('12:00');
    expect(to24HourTime('12:00 AM')).toBe('00:00');
    expect(to24HourTime('09:30 AM')).toBe('09:30');
    expect(to24HourTime('13:45')).toBe('13:45');
    expect(to24HourTime({ hours: 7, minutes: 5 })).toBe('07:05');
    expect(to24HourTime('')).toBeNull();
    expect(to24HourTime(undefined)).toBeNull();
  });

  it('formats times and ranges for display', () => {
    expect(formatTime12Hour('05:00:00')).toBe('5:00 AM');
    expect(formatTime12Hour('13:30:00')).toBe('1:30 PM');
    expect(formatTime12Hour('00:15:00')).toBe('12:15 AM');
    expect(formatTime12Hour(null)).toBe('');
    expect(formatPrayerRange(sample.fajr)).toBe('5:00 AM – 6:00 AM');
    expect(formatPrayerRange(null)).toBe('');
    expect(formatPrayerRange({ start: '05:00:00', end: null })).toBe('');
  });
});
