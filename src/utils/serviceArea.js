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
  // Bound the lookup so a hung connection cannot spin the map forever.
  const controller = typeof AbortController !== 'undefined'
    ? new AbortController()
    : null;
  const timeoutId = controller
    ? setTimeout(() => controller.abort(), 10000)
    : null;
  let response;
  try {
    response = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=pk&q=${query}`,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'AlimOnline/1.0',
        },
        ...(controller ? { signal: controller.signal } : {}),
      }
    );
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error('City map lookup timed out. Check your internet connection and try again.');
    }
    throw error;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  if (!response.ok) {
    throw new Error('City map lookup is unavailable. Check your internet connection and try again.');
  }

  const results = await response.json();
  const first = Array.isArray(results) ? results[0] : null;
  const latitude = Number(first?.lat);
  const longitude = Number(first?.lon);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
    || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    throw new Error(`Could not find a map location for ${cityName}.`);
  }

  return { latitude, longitude };
};
