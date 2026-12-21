import {
  geocodeCityCoordinates,
  normalizeServiceRadius,
} from '../src/utils/serviceArea';

describe('service area helpers', () => {
  it('keeps the selected radius between 5 and 100 km', () => {
    expect(normalizeServiceRadius(2)).toBe(5);
    expect(normalizeServiceRadius(72.4)).toBe(72);
    expect(normalizeServiceRadius(120)).toBe(100);
    expect(normalizeServiceRadius('invalid')).toBe(5);
  });

  it('looks up city coordinates in Pakistan', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ lat: '31.5204', lon: '74.3587' }],
    });

    await expect(geocodeCityCoordinates('Lahore')).resolves.toEqual({
      latitude: 31.5204,
      longitude: 74.3587,
    });
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('q=Lahore%2C%20Pakistan'),
      expect.objectContaining({
        headers: expect.objectContaining({ Accept: 'application/json' }),
      })
    );
  });

  it('surfaces an error when the city cannot be resolved', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [],
    });

    await expect(geocodeCityCoordinates('Unknown City'))
      .rejects.toThrow('Could not find a map location for Unknown City.');
  });
});
