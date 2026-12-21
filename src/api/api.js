import { Platform } from 'react-native';

const PORT = 9999;
const DEFAULT_ANDROID_URLS = [
  'http://10.0.2.2:9999',
  'http://localhost:9999',
];
const DEFAULT_IOS_URLS = [
  'http://localhost:9999',
  'http://127.0.0.1:9999',
];

const runtimeBaseUrl = global?.__API_BASE_URL__ || '';
const candidateUrls = runtimeBaseUrl
  ? [runtimeBaseUrl]
  : (Platform.OS === 'android'
    ? DEFAULT_ANDROID_URLS
    : Platform.OS === 'ios'
      ? DEFAULT_IOS_URLS
      : [`http://localhost:${PORT}`]);

let BASE_URL = candidateUrls[0];

// Allow overriding BASE_URL via runtime config or app settings
export const setApiBaseUrl = (url) => {
  BASE_URL = url;
  if (global) {
    global.__API_BASE_URL__ = url;
  }
};

export const getApiBaseUrl = () => BASE_URL;

const defaultHeaders = {
  Accept: 'application/json',
  'Content-Type': 'application/json',
};

// --- JWT session token -------------------------------------------------
// Held in memory here; AuthContext persists it (AsyncStorage when the
// native module is available) and restores it on app start.
let authToken = null;
let unauthorizedHandler = null;

export const setAuthToken = (token) => {
  authToken = token || null;
};

export const getAuthToken = () => authToken;

// AuthContext registers a logout callback so an expired/invalid token
// (HTTP 401 from a protected endpoint) ends the session cleanly.
export const setUnauthorizedHandler = (handler) => {
  unauthorizedHandler = handler || null;
};

const isAuthEndpoint = (path) =>
  path.startsWith('/api/auth/login') || path.startsWith('/api/auth/register');

async function request(path, method = 'GET', body, timeoutMs = 45000) {
  let lastError = null;

  for (const candidateUrl of candidateUrls) {
    BASE_URL = candidateUrl;

    try {
      const url = `${BASE_URL}${path}`;

      const fetchOptions = {
        method,
        headers: authToken
          ? { ...defaultHeaders, Authorization: `Bearer ${authToken}` }
          : defaultHeaders,
        body: body ? JSON.stringify(body) : undefined,
      };


      let timeoutId;
      try {
        const timeoutPromise = new Promise((_, reject) => {
          timeoutId = setTimeout(() => {
            console.error('❌ Request timeout after', timeoutMs / 1000, 'seconds');
            reject(new Error(`Network timeout after ${timeoutMs / 1000}s - Backend at ${BASE_URL} is not responding. Please check:\n1. Backend is running\n2. Network connection\n3. Machine IP address`));
          }, timeoutMs);
        });

        const fetchPromise = fetch(url, fetchOptions);
        const response = await Promise.race([fetchPromise, timeoutPromise]);

        const text = await response.text();
        let data = null;
        try {
          data = text ? JSON.parse(text) : null;
        } catch (e) {
          console.error('❌ Failed to parse response:', text);
          data = null;
        }


        if (!response.ok) {
          if (response.status === 401 && !isAuthEndpoint(path)) {
            // Token expired or invalid: drop it and let AuthContext log out.
            setAuthToken(null);
            if (unauthorizedHandler) {
              unauthorizedHandler();
            }
          }
          const errorMsg = data?.message || data?.error || `Request failed with status ${response.status}`;
          console.error(`❌ API Error: ${errorMsg}`);
          const apiError = new Error(errorMsg);
          apiError.status = response.status;
          throw apiError;
        }

        return data;
      } finally {
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
      }
    } catch (error) {
      if (error.status) {
        throw error;
      }

      lastError = error;
      console.warn(`⚠️ Request failed on ${candidateUrl}, trying next backend URL if available.`, error.message);
    }
  }

  console.error('❌ API Request Error:', {
    path,
    method,
    attemptedUrls: candidateUrls,
    errorMessage: lastError?.message,
    errorStack: lastError?.stack,
  });
  throw lastError || new Error('Unable to reach backend server');
}

export const authApi = {
  login: async (email, password) => {
    return request('/api/auth/login', 'POST', { email, password });
  },
  register: async (registrationData) => {
    return request('/api/auth/register', 'POST', registrationData);
  },
  getProfile: async (userId) => {
    return request(`/api/auth/profile/${userId}`);
  },
  updateProfile: async (userId, updateData) => {
    return request(`/api/users/${userId}`, 'PUT', updateData);
  },
  updateAlimProfile: async (userId, updateData) => {
    return request(`/api/users/${userId}/alim-profile`, 'PUT', updateData);
  },
  updateLocation: async (userId, latitude, longitude) => {
    return request(`/api/auth/update-location/${userId}`, 'POST', { latitude, longitude });
  },
};

export const requestsApi = {
  getRequestsForAlim: async (alimId) => {
    return request(`/api/requests/alim/${alimId}`);
  },
  getRequestsForCustomer: async (customerId) => {
    return request(`/api/requests/customer/${customerId}`);
  },
  createRequest: async (requestData) => {
    return request('/api/requests', 'POST', requestData);
  },
  updateStatus: async (id, status) => {
    return request(`/api/requests/${id}/status`, 'PUT', { status });
  },
};

export const appointmentsApi = {
  getAppointmentsForAlim: async (alimId) => {
    return request(`/api/appointments/alim/${alimId}`);
  },
  getAppointmentsForCustomer: async (customerId) => {
    return request(`/api/appointments/customer/${customerId}`);
  },
  getCustomerHistory: async (customerId) => {
    return request(`/api/appointments/history/customer/${customerId}`);
  },
  getAlimHistory: async (alimId) => {
    return request(`/api/appointments/history/alim/${alimId}`);
  },
  getNearbyAlims: async (customerLatitude, customerLongitude, radiusKm = 50, customerId, outOfRangeOnly = false) => {
    const customerQuery = customerId ? `&customerId=${customerId}` : '';
    const rangeQuery = outOfRangeOnly ? '&outOfRangeOnly=true' : '';
    return request(`/api/appointments/nearby?customerLatitude=${customerLatitude}&customerLongitude=${customerLongitude}&radiusKm=${radiusKm}${customerQuery}${rangeQuery}`);
  },
  createAppointment: async (appointmentData) => {
    return request('/api/appointments', 'POST', appointmentData);
  },
  markComplete: async (id) => {
    return request(`/api/appointments/${id}/complete`, 'PUT');
  },
};

export const favoritesApi = {
  getForCustomer: async (customerId) => {
    return request(`/api/favorites/customer/${customerId}`);
  },
  add: async (customerId, alimId) => {
    return request(`/api/favorites/customer/${customerId}/alim/${alimId}`, 'PUT');
  },
  remove: async (customerId, alimId) => {
    return request(`/api/favorites/customer/${customerId}/alim/${alimId}`, 'DELETE');
  },
};

export const ratingsApi = {
  create: async (ratingData) => {
    return request('/api/ratings', 'POST', ratingData);
  },
  createAlimFeedback: async (feedbackData) => {
    return request('/api/ratings/alim', 'POST', feedbackData);
  },
};

export const servicesApi = {
  getAll: async () => request('/api/services'),
};

export const teachingApi = {
  getAttendanceForCustomer: async (customerId) => request(`/api/teaching/attendance/customer/${customerId}`),
  getAttendanceForAlim: async (alimId) => request(`/api/teaching/attendance/alim/${alimId}`),
  getStudentProfile: async (alimId, customerId) =>
    request(`/api/teaching/attendance/alim/${alimId}/student/${customerId}`),
  updateAttendance: async (appointmentId, alimId, status) => request(
    `/api/teaching/attendance/appointment/${appointmentId}`,
    'PUT',
    { alimId, status }
  ),
  getQuranProgress: async (customerId) =>
    request(`/api/teaching/quran-progress/customer/${customerId}`),
  markQuranAyahRead: async (customerId, surahNumber, progress) =>
    request(
      `/api/teaching/quran-progress/customer/${customerId}/surah/${surahNumber}`,
      'PUT',
      progress,
    ),
};

export const availabilityApi = {
  getAvailabilityForAlim: async (alimId) => {
    return request(`/api/availability/alim/${alimId}`);
  },
  saveAvailability: async (availabilityData) => {
    return request('/api/availability', 'POST', availabilityData);
  },
  updateAvailability: async (id, availabilityData) => {
    return request(`/api/availability/${id}`, 'PUT', availabilityData);
  },
};
