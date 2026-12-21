const {
  getSelectedServiceIds,
  getSelectedServices,
  resolveServiceId,
} = require('../src/utils/serviceMapping');

describe('service mapping', () => {
  it('uses the selected service id when a valid value is provided', () => {
    expect(resolveServiceId({ id: '3', name: 'Janaza' })).toBe(3);
  });

  it('maps Quran Teaching to the correct backend service id', () => {
    expect(
      resolveServiceId({ id: 'quran-teaching', name: 'Quran Teaching' }),
    ).toBe(1001);
  });

  it('falls back by name for legacy or unknown ids', () => {
    expect(resolveServiceId({ id: 'unknown', name: 'Nikah' })).toBe(4);
  });

  it('saves and restores Quran Teaching by its backend service id', () => {
    const selection = {
      Nikah: false,
      Dua: false,
      Janaza: false,
      'Quran Khawani': false,
      'Quran Teaching': true,
    };

    const selectedServiceIds = getSelectedServiceIds(selection);

    expect(selectedServiceIds).toEqual([1001]);
    expect(
      getSelectedServices(Object.keys(selection), selectedServiceIds, {}),
    ).toEqual(selection);
  });
});
