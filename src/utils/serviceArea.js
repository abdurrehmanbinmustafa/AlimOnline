export const SERVICE_RADIUS_MIN_KM = 5;
export const SERVICE_RADIUS_MAX_KM = 100;

export const normalizeServiceRadius = (value) => {
  const radius = Number(value);
  if (!Number.isFinite(radius)) return SERVICE_RADIUS_MIN_KM;

  return Math.min(
    SERVICE_RADIUS_MAX_KM,
    Math.max(SERVICE_RADIUS_MIN_KM, Math.round(radius))
  );
};

export const geocodeCityCoordinates = async (city) => {
  const cityName = String(city || '').trim();
  if (!cityName) {
    throw new Error('Choose a city before loading its map.');
  }

  const query = encodeURIComponent(`${cityName}, Pakistan`);
  const response = await fetch(
    `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=pk&q=${query}`,
    {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'AlimOnline/1.0',
      },
    }
  );

  if (!response.ok) {
    throw new Error('City map lookup is unavailable. Check your internet connection and try again.');
  }

  const results = await response.json();
  const latitude = Number(results?.[0]?.lat);
  const longitude = Number(results?.[0]?.lon);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
    || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    throw new Error(`Could not find a map location for ${cityName}.`);
  }

  return { latitude, longitude };
};
