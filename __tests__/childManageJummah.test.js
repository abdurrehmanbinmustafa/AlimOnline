const fs = require('fs');
const path = require('path');
const { prayerAtTime, slotOverlapsPrayer, blockedSlotsForPrayerTimes, validatePrayerTimes } =
  require('../src/utils/prayerTimeRanges');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

describe('namaz slot blocking rule', () => {
  const times = { zuhr: { start: '13:00:00', end: '13:30:00' } };
  it('a 1:00-1:30 namaz blocks the whole 1:00 one-hour slot (overlap rule)', () => {
    expect(slotOverlapsPrayer(times, '13:00')).toMatchObject({ key: 'zuhr' });
    expect(slotOverlapsPrayer(times, '12:00')).toBeNull();
    expect(slotOverlapsPrayer(times, '14:00')).toBeNull();
    expect(Object.keys(blockedSlotsForPrayerTimes(times, ['12:00', '13:00', '14:00']))).toEqual(['13:00']);
  });
});

describe('Jummah prayer time', () => {
  const times = {
    zuhr: { start: '13:00:00', end: '13:30:00' },
    jummah: { start: '13:00:00', end: '14:30:00' },
  };
  it('Jummah may overlap Zuhr (it replaces Zuhr on Friday)', () => {
    expect(validatePrayerTimes(times)).toBe('');
  });
  it('Jummah blocks only on Friday (day 5)', () => {
    expect(prayerAtTime(times, '14:00', 5)).toMatchObject({ key: 'jummah' });
    expect(prayerAtTime(times, '14:00', 4)).toBeNull();
    expect(prayerAtTime(times, '14:00')).toBeNull();
    expect(slotOverlapsPrayer(times, '14:00', 60, 5)).toMatchObject({ key: 'jummah' });
    expect(slotOverlapsPrayer(times, '14:00', 60, 6)).toBeNull();
  });
  it('backend stores Jummah and respects it Friday-only', () => {
    expect(read('backend/api/AlimNext.Api/Models/DomainModels.cs')).toContain('JummahTime');
    expect(read('backend/api/AlimNext.Api/Program.cs')).toContain('jummah_time');
    expect(read('backend/api/AlimNext.Api/Controllers/ServiceRequestsController.cs'))
      .toContain('prayer.Name == "Jummah" && date.DayOfWeek != DayOfWeek.Friday');
    expect(read('src/api/api.js')).toContain('jummahTime');
  });
});

describe('child edit, deactivate, search, attendance percentage', () => {
  it('My Children has search, edit and deactivate/reactivate', () => {
    const screen = read('src/screens/QuranChildrenScreen.js');
    expect(screen).toContain('Search by child name');
    expect(screen).toContain('visibleChildren');
    expect(screen).toContain('childrenApi.updateChild');
    expect(screen).toContain('childrenApi.deleteChild');
    expect(screen).toContain('childrenApi.reactivateChild');
    expect(screen).toContain('Edit child');
  });
  it('child profile edits details and shows attendance percentage with ratio', () => {
    const screen = read('src/screens/QuranChildProfileScreen.js');
    expect(screen).toContain('Edit name, age and gender');
    expect(screen).toContain('attendancePercent');
    expect(screen).toContain('present ·');
    expect(screen).toContain('absent');
  });
  it('backend soft-deletes children and keeps is_active', () => {
    const controller = read('backend/api/AlimNext.Api/Controllers/QuranController.cs');
    expect(controller).toContain('[HttpDelete("children/{id:int}")]');
    expect(controller).toContain('child.IsActive = false');
    expect(controller).toContain('reactivate');
    expect(read('backend/api/AlimNext.Api/Program.cs')).toContain('quran_children');
    expect(read('src/api/api.js')).toContain('deleteChild');
  });
});
