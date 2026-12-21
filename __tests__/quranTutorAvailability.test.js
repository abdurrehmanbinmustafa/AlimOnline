const {
  findBookingSlots,
  normalizeAvailability,
} = require('../src/utils/quranTutorAvailability');

describe('Quran tutor availability', () => {
  it('normalizes saved availability day and TimeOnly response formats', () => {
    expect(normalizeAvailability([
      {
        day: 'Mon',
        startTime: '18:00:00',
        endTime: '19:00:00',
      },
    ])).toEqual([
      {
        day: 'Monday',
        startTime: '18:00',
        endTime: '19:00',
      },
    ]);
  });

  it('matches the selected time within the saved hourly range', () => {
    const availability = normalizeAvailability([
      {
        availableDay: 'Monday',
        startTime: '18:00:00',
        endTime: '19:00:00',
      },
    ]);

    expect(findBookingSlots(availability, ['Monday'], 18 * 60 + 30, false))
      .toEqual({
        matchingSlot: availability[0],
        bookingSlot: availability[0],
      });
    expect(findBookingSlots(availability, ['Monday'], 19 * 60, false))
      .toEqual({
        matchingSlot: null,
        bookingSlot: null,
      });
  });

  it('offers a saved slot on the requested day when exact time differs', () => {
    const availability = normalizeAvailability([
      { day: 'Tuesday', startTime: '10:00', endTime: '11:00' },
      { day: 'Monday', startTime: '18:00', endTime: '19:00' },
    ]);

    expect(findBookingSlots(availability, ['Monday'], 17 * 60, true))
      .toEqual({
        matchingSlot: null,
        bookingSlot: availability[1],
      });
    expect(findBookingSlots(availability, ['Monday'], 17 * 60, false))
      .toEqual({
        matchingSlot: null,
        bookingSlot: null,
      });
  });
});
