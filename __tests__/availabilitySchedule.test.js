const {
  AVAILABILITY_TIME_SLOTS,
  createEmptyAvailability,
  transformAvailabilityListToGrid,
  transformGridToApiFormat,
} = require('../src/utils/availabilitySchedule');

describe('Alim availability schedule', () => {
  it('keeps selectable one-hour slots throughout the day', () => {
    expect(AVAILABILITY_TIME_SLOTS).toHaveLength(24);
    expect(AVAILABILITY_TIME_SLOTS).toContain('12:00');
    expect(AVAILABILITY_TIME_SLOTS).toContain('13:00');
    expect(AVAILABILITY_TIME_SLOTS).toContain('23:00');
  });

  it('saves selected hourly slots as ordered, separate ranges', () => {
    const availability = createEmptyAvailability();
    availability.fri.times['14:00'] = true;
    availability.fri.times['12:00'] = true;

    expect(transformGridToApiFormat(availability)).toEqual([
      { day: 'Friday', startTime: '12:00:00', endTime: '13:00:00' },
      { day: 'Friday', startTime: '14:00:00', endTime: '15:00:00' },
    ]);
  });

  it('restores saved ranges to the selected time blocks', () => {
    const grid = transformAvailabilityListToGrid([
      { availableDay: 'Friday', startTime: '12:00:00', endTime: '14:00:00' },
    ]);

    expect(grid.fri.times['12:00']).toBe(true);
    expect(grid.fri.times['13:00']).toBe(true);
    expect(grid.fri.times['14:00']).toBeUndefined();
  });

  it('represents the last daily block without an invalid 24:00 end time', () => {
    const availability = createEmptyAvailability();
    availability.sun.times['23:00'] = true;

    expect(transformGridToApiFormat(availability)).toContainEqual({
      day: 'Sunday',
      startTime: '23:00:00',
      endTime: '23:59:59',
    });
  });

  it('omits hourly slots blocked for namaz on every day', () => {
    const availability = createEmptyAvailability();
    availability.fri.times['12:00'] = true;
    availability.fri.times['13:00'] = true;
    availability.fri.times['14:00'] = true;
    availability.sat.times['13:00'] = true;
    availability.sat.times['15:00'] = true;

    // Namaz times come from the Alim profile and apply daily, so a
    // plain set/array of blocked slots blocks them on all days.
    const expected = [
      { day: 'Friday', startTime: '12:00:00', endTime: '13:00:00' },
      { day: 'Friday', startTime: '14:00:00', endTime: '15:00:00' },
      { day: 'Saturday', startTime: '15:00:00', endTime: '16:00:00' },
    ];
    expect(transformGridToApiFormat(availability, new Set(['13:00']))).toEqual(
      expected,
    );
    expect(transformGridToApiFormat(availability, ['13:00'])).toEqual(expected);
  });

  it('also accepts per-day blocked slots', () => {
    const availability = createEmptyAvailability();
    availability.fri.times['12:00'] = true;
    availability.fri.times['13:00'] = true;
    availability.sat.times['13:00'] = true;

    expect(
      transformGridToApiFormat(availability, { fri: ['13:00'] }),
    ).toEqual([
      { day: 'Friday', startTime: '12:00:00', endTime: '13:00:00' },
      { day: 'Saturday', startTime: '13:00:00', endTime: '14:00:00' },
    ]);
  });
});
