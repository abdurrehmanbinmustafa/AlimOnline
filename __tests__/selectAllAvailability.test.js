const fs = require('fs');
const path = require('path');

import {
  AVAILABILITY_TIME_SLOTS,
  areAllSelectableSlotsSelected,
  createEmptyAvailability,
  selectableAvailabilitySlots,
  setDayAvailabilitySelection,
  transformGridToApiFormat,
} from '../src/utils/availabilitySchedule';
import {
  blockedSlotsForPrayerTimes,
  normalizePrayerTimes,
} from '../src/utils/prayerTimeRanges';

const prayerTimes = normalizePrayerTimes({
  fajr: { start: '05:00', end: '05:30' },
  zuhr: { start: '13:00', end: '13:30' },
  jummah: { start: '13:30', end: '14:30' },
});

describe('availability Select All', () => {
  test('selects every slot except namaz-blocked slots', () => {
    const blocked = blockedSlotsForPrayerTimes(prayerTimes, AVAILABILITY_TIME_SLOTS, 1); // Monday
    const grid = setDayAvailabilitySelection(createEmptyAvailability(), 'mon', blocked, true);
    expect(grid.mon.times['05:00']).toBe(false); // Fajr
    expect(grid.mon.times['13:00']).toBe(false); // Zuhr 13:00-13:30 blocks the hour
    expect(grid.mon.times['14:00']).toBe(true); // Jummah does not block Monday
    expect(grid.mon.times['09:00']).toBe(true);
    expect(
      Object.values(grid.mon.times).filter(Boolean).length,
    ).toBe(selectableAvailabilitySlots(blocked).length);
    expect(areAllSelectableSlotsSelected(grid, 'mon', blocked)).toBe(true);
    // Other days untouched
    expect(Object.values(grid.tue.times).filter(Boolean).length).toBe(0);
  });

  test('Jummah slot is excluded on Friday only', () => {
    const fridayBlocked = blockedSlotsForPrayerTimes(prayerTimes, AVAILABILITY_TIME_SLOTS, 5);
    const grid = setDayAvailabilitySelection(createEmptyAvailability(), 'fri', fridayBlocked, true);
    expect(grid.fri.times['13:00']).toBe(false);
    expect(grid.fri.times['14:00']).toBe(false); // Jummah 13:30-14:30 overlaps
    expect(grid.fri.times['15:00']).toBe(true);
  });

  test('Clear All deselects the day', () => {
    const blocked = blockedSlotsForPrayerTimes(prayerTimes, AVAILABILITY_TIME_SLOTS, 1);
    const selected = setDayAvailabilitySelection(createEmptyAvailability(), 'mon', blocked, true);
    const cleared = setDayAvailabilitySelection(selected, 'mon', blocked, false);
    expect(Object.values(cleared.mon.times).filter(Boolean).length).toBe(0);
    expect(areAllSelectableSlotsSelected(cleared, 'mon', blocked)).toBe(false);
  });

  test('saved ranges never include namaz or Friday Jummah hours', () => {
    const blockedByDay = {
      mon: Object.keys(blockedSlotsForPrayerTimes(prayerTimes, AVAILABILITY_TIME_SLOTS, 1)),
      fri: Object.keys(blockedSlotsForPrayerTimes(prayerTimes, AVAILABILITY_TIME_SLOTS, 5)),
    };
    let grid = createEmptyAvailability();
    grid = setDayAvailabilitySelection(grid, 'mon', blockedByDay.mon, true);
    grid = setDayAvailabilitySelection(grid, 'fri', blockedByDay.fri, true);
    const ranges = transformGridToApiFormat(grid, blockedByDay);
    const covers = (day, hour) =>
      ranges.some(
        r => r.day === day && r.startTime <= `${hour}:00:00` && r.endTime > `${hour}:00:00`,
      );
    expect(covers('Monday', '05')).toBe(false);
    expect(covers('Monday', '13')).toBe(false);
    expect(covers('Monday', '14')).toBe(true);
    expect(covers('Friday', '14')).toBe(false);
    expect(covers('Friday', '15')).toBe(true);
  });

  test('screen has Select All / Clear All button above the slot grid', () => {
    const screen = fs.readFileSync(
      path.join(__dirname, '..', 'src/screens/alim/AlimAvailability.js'),
      'utf8',
    );
    expect(screen).toContain("'Clear All' : 'Select All'");
    expect(screen).toContain('Namaz times stay blocked');
    expect(screen.indexOf('styles.selectAllRow')).toBeLessThan(
      screen.indexOf('styles.slotGrid'),
    );
    expect(screen).toContain('blockedByDay');
  });
});
