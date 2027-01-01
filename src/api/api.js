import { NativeModules, Platform } from 'react-native';
import { TOTAL_RUKUS, juzForRuku, rukuAyahRange } from '../utils/quranRuku';
import { alimTitle, normalizeGender } from '../utils/gender';
import { normalizeCourseTypes, normalizeCustomCourse } from '../utils/courseTypes';
import { normalizeLessonNote } from '../utils/lessonNote';

// AlimOnline common backend (AlimNext.Api, backend/api/AlimNext.Api).
// Runs on port 5233. Auth is a cookie session
// (AlimNext.Session), so every request sends credentials: 'include'.
// This file is the adapter: screens keep calling the same functions and
// receiving the same shapes as before; translation to the new backend's
// routes/DTOs happens here.
const PORT = 5233;
const metroScriptUrl = NativeModules.SourceCode?.getConstants?.().scriptURL;
const metroHost = typeof metroScriptUrl === 'string'
  ? metroScriptUrl.match(/^https?:\/\/([^/:]+)/)?.[1]
  : null;
const DEFAULT_ANDROID_URLS = [
  ...(metroHost ? [`http://${metroHost}:${PORT}`] : []),
  `http://10.0.2.2:${PORT}`,
  `http://localhost:${PORT}`,
];
const DEFAULT_IOS_URLS = [`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`];

const runtimeBaseUrl = global?.__API_BASE_URL__ || '';
let candidateUrls = runtimeBaseUrl
  ? [runtimeBaseUrl]
  : Platform.OS === 'android'
    ? DEFAULT_ANDROID_URLS
    : Platform.OS === 'ios'
      ? DEFAULT_IOS_URLS
      : [`http://localhost:${PORT}`];
let BASE_URL = candidateUrls[0];

export const setApiBaseUrl = (url) => {
  const normalized = String(url || '').replace(/\/+$/, '');
  if (!normalized) return;
  BASE_URL = normalized;
  candidateUrls = [normalized];
  if (global) global.__API_BASE_URL__ = normalized;
};
export const getApiBaseUrl = () => BASE_URL;

// Cookie session: no bearer token. Kept for AuthContext compatibility;
// the value is only a local "session exists" marker.
let authToken = null;
let unauthorizedHandler = null;
export const setAuthToken = (token) => { authToken = token || null; };
export const getAuthToken = () => authToken;
export const setUnauthorizedHandler = (handler) => { unauthorizedHandler = handler || null; };

const isAuthEndpoint = (path) =>
  path.startsWith('/api/auth/login') || path.startsWith('/api/auth/register');

async function request(path, method = 'GET', body, timeoutMs = 45000) {
  let lastError = null;
  for (const candidateUrl of candidateUrls) {
    BASE_URL = candidateUrl;
    try {
      const fetchOptions = {
        method,
        credentials: 'include',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: body !== undefined && body !== null ? JSON.stringify(body) : undefined,
      };
      let timeoutId;
      try {
        const timeoutPromise = new Promise((_, reject) => {
          timeoutId = setTimeout(() => {
            const e = new Error(`Network timeout after ${timeoutMs / 1000}s - Backend at ${BASE_URL} is not responding. Please check:\n1. Backend is running (dotnet run in backend/api/AlimNext.Api)\n2. Network connection\n3. Machine IP address`);
            e.isTimeout = true;
            reject(e);
          }, timeoutMs);
        });
        const response = await Promise.race([fetch(`${BASE_URL}${path}`, fetchOptions), timeoutPromise]);
        const text = await response.text();
        let data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
        if (!response.ok) {
          if (response.status === 401 && !isAuthEndpoint(path)) {
            setAuthToken(null);
            if (unauthorizedHandler) unauthorizedHandler();
          }
          const validationMsg = data?.errors ? Object.values(data.errors).flat().find(Boolean) : null;
          const errorMsg = data?.error || data?.message || validationMsg
            || `Request failed with status ${response.status}`;
          const apiError = new Error(errorMsg);
          apiError.status = response.status;
          throw apiError;
        }
        return data;
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    } catch (error) {
      if (error.status) throw error;
      if (error.isTimeout && method !== 'GET' && method !== 'PUT' && method !== 'DELETE') throw error;
      lastError = error;
    }
  }
  throw lastError || new Error('Unable to reach backend server');
}

const qs = (params) => {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`);
  return parts.length ? `?${parts.join('&')}` : '';
};
const asArray = (data, key) => (Array.isArray(data) ? data : data?.[key] || []);

// --- Service id translation -------------------------------------------
// Old app used fixed ids (Nikah 4, Dua 5, Janaza 6, Quran Khawani 7,
// Quran Teaching 1001). New backend seeds its own ids, so resolve by name.
const OLD_SERVICE_NAME = {
  4: 'Nikah', 5: 'Dua', 6: 'Janaza', 7: 'Quran Khawani',
  1001: 'Quran Tutor', 1: 'Quranic Consultation', 2: 'Islamic Counseling', 3: 'Fiqh Teaching',
};
const NAME_TO_OLD_ID = {
  nikah: 4, dua: 5, janaza: 6, janazah: 6, 'quran khawani': 7,
  'quran tutor': 1001, 'quran teaching': 1001, aqiqa: 8,
};
let serviceCache = null;
async function backendServices() {
  if (!serviceCache) {
    const data = await request('/api/services');
    serviceCache = asArray(data, 'services');
  }
  return serviceCache;
}
async function toBackendServiceId(oldId) {
  const name = OLD_SERVICE_NAME[Number(oldId)];
  if (!name) return oldId;
  const services = await backendServices();
  const match = services.find((s) => String(s.name).toLowerCase() === name.toLowerCase());
  return match ? match.id : oldId;
}
const toOldServiceId = (name) => NAME_TO_OLD_ID[String(name || '').trim().toLowerCase()] || null;

// --- Normalizers (new DTO -> shape screens already use) ----------------
const PRAYER_KEYS = { fajr: 'fajr', dhuhr: 'zuhr', zuhr: 'zuhr', jummah: 'jummah', asr: 'asr', maghrib: 'maghrib', isha: 'isha' };
function normalizePrayerTimes(list) {
  if (!Array.isArray(list)) return list || null;
  const out = {};
  list.forEach((p) => {
    const key = PRAYER_KEYS[String(p.name || '').toLowerCase()];
    if (key && p.time) out[key] = { start: String(p.time).slice(0, 5), end: p.endTime ? String(p.endTime).slice(0, 5) : null };
  });
  return out;
}
function normalizeUser(u) {
  if (!u) return u;
  return {
    ...u,
    userId: u.userId ?? u.id,
    id: u.id ?? u.userId,
    phoneNumber: u.phoneNumber ?? u.phone ?? null,
    gender: normalizeGender(u.gender) || null,
    role: u.role ? u.role.charAt(0).toUpperCase() + u.role.slice(1).toLowerCase() : u.role,
  };
}
function normalizeAlimCard(a) {
  if (!a) return a;
  return {
    ...a,
    id: a.id ?? a.alimId ?? a.userId,
    alimId: a.alimId ?? a.id ?? a.userId,
    userId: a.userId ?? a.id ?? a.alimId,
    fullName: a.name || a.fullName,
    name: a.name || a.fullName,
    gender: normalizeGender(a.gender) || null,
    title: a.title || alimTitle(a.gender),
    rating: a.rating ?? 0,
    reviewCount: a.reviews ?? a.reviewCount ?? 0,
    distanceKm: a.distanceKm ?? null,
    serviceRadius: a.searchRadiusKm,
    selectedServiceIds: (a.services || []).map(toOldServiceId).filter(Boolean),
    prayerTimes: normalizePrayerTimes(a.prayerTimes),
    isAvailable: a.isAvailable !== false,
    weekendOff: a.weekendOff === true,
  };
}
function normalizeRequest(r) {
  if (!r) return r;
  const appt = r.appointment || null;
  return {
    ...r,
    id: r.id ?? r.requestId,
    requestId: r.requestId ?? r.id,
    requestedDate: r.requestDate,
    requestedTime: r.requestTime,
    serviceName: r.service?.name || r.serviceName,
    service: r.service ? { ...r.service, serviceName: r.service.name } : r.service,
    alimName: r.alim?.fullName || r.alimName,
    customerName: r.customer?.fullName || r.customerName,
    appointment: appt ? normalizeAppointment({ ...appt, serviceRequest: r }) : null,
  };
}
function normalizeAppointment(a) {
  if (!a) return a;
  const sr = a.serviceRequest || {};
  const scheduled = a.scheduledAt ? String(a.scheduledAt) : '';
  return {
    ...a,
    id: a.id ?? a.appointmentId,
    appointmentId: a.appointmentId ?? a.id,
    requestId: a.serviceRequestId ?? sr.id ?? sr.requestId,
    customerId: sr.customerId,
    alimId: sr.alimId,
    appointmentDate: scheduled.slice(0, 10) || sr.requestDate,
    appointmentTime: scheduled.slice(11, 16) || sr.requestTime,
    customerName: sr.customer?.fullName || a.customerName,
    alimName: sr.alim?.fullName || a.alimName,
    serviceName: sr.service?.name || a.serviceName,
    service: sr.service ? { ...sr.service, serviceName: sr.service.name } : a.service,
    status: a.status === 'scheduled' ? 'accepted' : a.status,
  };
}
// Appointments in the new backend hang off service-requests; build the
// appointment list screens expect from the requests list.
async function appointmentsFromRequests(params) {
  const data = await request(`/api/service-requests${qs(params)}`);
  return asArray(data, 'requests')
    .filter((r) => r.appointment)
    .map((r) => normalizeAppointment({ ...r.appointment, serviceRequest: r }));
}

export const authApi = {
  login: async (email, password) => {
    const user = normalizeUser(await request('/api/auth/login', 'POST', { email, password }));
    return { token: 'cookie-session', userId: user.userId, user };
  },
  register: async (data) => request('/api/auth/register', 'POST', {
    ...data,
    gender: normalizeGender(data.gender) || undefined,
    role: String(data.role || 'customer').toLowerCase(),
  }),
  logout: async () => request('/api/auth/logout', 'POST'),
  getSession: async () => normalizeUser(await request('/api/auth/session')),
  getProfile: async (userId) => {
    const user = normalizeUser(await request(`/api/users/${userId}`));
    if (String(user.role).toLowerCase() !== 'alim') return user;
    try {
      const card = normalizeAlimCard(await request(`/api/alims/${userId}`));
      return {
        ...user,
        gender: user.gender || card.gender || null,
        title: card.title || alimTitle(user.gender || card.gender),
        alimId: userId,
        qualification: card.qualification,
        bio: card.bio,
        area: card.area,
        city: card.city || user.city,
        latitude: card.latitude,
        longitude: card.longitude,
        serviceRadius: card.searchRadiusKm,
        selectedServiceIds: card.selectedServiceIds,
        services: card.services,
        prayerTimes: card.prayerTimes,
        isAvailable: card.isAvailable !== false,
        weekendOff: card.weekendOff === true,
        rating: card.rating,
        reviewCount: card.reviewCount,
      };
    } catch (e) {
      return { ...user, alimId: userId };
    }
  },
  updateProfile: async (userId, updateData) => {
    await request(`/api/users/${userId}`, 'PUT', {
      ...updateData,
      gender: normalizeGender(updateData?.gender) || undefined,
    });
    return authApi.getProfile(userId);
  },
  updateAlimProfile: async (userId, updateData) => {
    const d = updateData || {};
    await request(`/api/users/${userId}`, 'PUT', {
      fullName: d.fullName, email: d.email, phoneNumber: d.phoneNumber ?? d.phone,
      city: d.city, fiqh: d.selectedFiqh ?? d.fiqh, age: d.age,
      gender: normalizeGender(d.gender) || undefined,
    });
    const pt = d.prayerTimes || {};
    const prayer = (key) => pt[key]?.start || pt[key]?.from || null;
    const prayerEnd = (key) => pt[key]?.end || pt[key]?.to || null;
    const serviceNames = (d.selectedServiceIds || [])
      .map((id) => OLD_SERVICE_NAME[Number(id)]).filter(Boolean);
    await request(`/api/alims/${userId}`, 'PUT', {
      userId,
      bio: d.bio,
      qualification: d.qualification,
      experienceYears: d.experienceYears,
      area: d.area ?? d.serviceArea,
      city: d.city,
      latitude: d.latitude,
      longitude: d.longitude,
      searchRadiusKm: d.serviceRadius ?? d.searchRadiusKm,
      fiqh: d.selectedFiqh ?? d.fiqh,
      gender: normalizeGender(d.gender) || undefined,
      services: serviceNames.length ? serviceNames : undefined,
      fajrTime: prayer('fajr'), fajrEndTime: prayerEnd('fajr'),
      dhuhrTime: prayer('zuhr'), dhuhrEndTime: prayerEnd('zuhr'),
      jummahTime: prayer('jummah'), jummahEndTime: prayerEnd('jummah'),
      asrTime: prayer('asr'), asrEndTime: prayerEnd('asr'),
      maghribTime: prayer('maghrib'), maghribEndTime: prayerEnd('maghrib'),
      ishaTime: prayer('isha'), ishaEndTime: prayerEnd('isha'),
    });
    return authApi.getProfile(userId);
  },
  updateLocation: async (userId, latitude, longitude) => {
    try {
      return await request(`/api/alims/${userId}`, 'PUT', { userId, latitude, longitude });
    } catch (e) {
      return { success: false };
    }
  },
};

export const requestsApi = {
  getRequestsForAlim: async (alimId) => {
    const [data, quran] = await Promise.all([
      request(`/api/service-requests${qs({ alimId })}`),
      request(`/api/quran/requests${qs({ teacherId: alimId })}`).catch(() => []),
    ]);
    const service = asArray(data, 'requests').map(normalizeRequest);
    const enrollments = asArray(quran, 'requests').map((r) => ({
      id: r.enrollmentId, requestId: r.enrollmentId, isQuranEnrollment: true,
      customerId: r.studentId, alimId, status: 'pending',
      serviceName: 'Quran Teaching', customerName: r.studentName,
      childId: r.childId, studentGender: r.studentGender, studentAge: r.age,
      courseTypes: normalizeCourseTypes(r.courseTypes),
      customCourse: normalizeCustomCourse(r.customCourse),
      parentId: r.parentId ?? r.studentId, parentName: r.parentName,
      customer: { fullName: r.studentName, email: r.email, phone: r.phone, fiqh: r.fiqh },
      notes: r.notes, requestedDate: r.requestedAt ? String(r.requestedAt).slice(0, 10) : null,
      requestedTime: r.scheduleTime ? String(r.scheduleTime).slice(0, 5) : null,
    }));
    return [...enrollments, ...service];
  },
  getRequestsForCustomer: async (customerId) => {
    const data = await request(`/api/service-requests${qs({ customerId })}`);
    return asArray(data, 'requests').map(normalizeRequest);
  },
  createRequest: async (data) => {
    if (Number(data.serviceId) === 1001) {
      // Quran Teaching -> enrollment request on the new backend.
      const days = (data.preferredDays || []).map((d) => (
        typeof d === 'number' ? d : ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
          .indexOf(String(d).toLowerCase())
      )).filter((d) => d >= 0 && d <= 6);
      return request('/api/quran/enrollments', 'POST', {
        studentId: data.customerId,
        teacherId: data.alimId,
        childId: data.childId,
        studentName: data.studentName,
        studentGender: data.studentGender,
        studentAge: data.studentAge,
        guardianName: data.guardianName,
        scheduleDays: days.length ? days : undefined,
        courseTypes: normalizeCourseTypes(data.courseTypes),
        customCourse: normalizeCustomCourse(data.customCourse) || undefined,
        scheduleTime: data.requestedTime || data.requestTime,
        notes: data.notes,
        guardianPhone: data.studentPhone,
        location: data.searchArea || data.location,
      });
    }
    return request('/api/service-requests', 'POST', {
      customerId: data.customerId,
      alimId: data.alimId,
      serviceId: await toBackendServiceId(data.serviceId),
      fiqh: data.fiqh,
      locationAddress: data.locationAddress || data.location,
      latitude: data.latitude,
      longitude: data.longitude,
      requestDate: data.requestedDate || data.requestDate,
      requestTime: data.requestedTime || data.requestTime,
      notes: data.notes,
    });
  },
  // status: accepted -> accept endpoint (creates appointment);
  // rejected/cancelled/completed -> status patch. Quran enrollment
  // requests are answered through the quran requests endpoint; the
  // caller passes the request object when it has one.
  updateStatus: async (id, status, requestObj) => {
    const s = String(status).toLowerCase();
    if (requestObj?.isQuranEnrollment) {
      return request(`/api/quran/requests/${id}${qs({ teacherId: requestObj.alimId })}`, 'PATCH',
        { status: s === 'accepted' ? 'accepted' : 'rejected' });
    }
    if (s === 'accepted') {
      return request(`/api/service-requests/${id}/accept`, 'POST', { alimId: requestObj?.alimId });
    }
    return request(`/api/service-requests/${id}/status`, 'PATCH', { status: s });
  },
};

export const appointmentsApi = {
  getAppointmentsForAlim: async (alimId) => appointmentsFromRequests({ alimId }),
  getAppointmentsForCustomer: async (customerId) => appointmentsFromRequests({ customerId }),
  getCustomerHistory: async (customerId) => appointmentsFromRequests({ customerId }),
  getAlimHistory: async (alimId) => appointmentsFromRequests({ alimId }),
  getNearbyAlims: async (customerLatitude, customerLongitude, radiusKm = 50, customerId, outOfRangeOnly = false, options = {}) => {
    const params = {
      latitude: customerLatitude,
      longitude: customerLongitude,
      customerId,
      fiqh: options.fiqh,
      gender: normalizeGender(options.gender) || undefined,
      requestDate: options.date,
      requestTime: options.time,
      includeOutOfRange: outOfRangeOnly ? true : undefined,
      outOfRange: outOfRangeOnly ? true : undefined,
    };
    if (options.serviceId) params.serviceId = await toBackendServiceId(options.serviceId);
    const data = await request(`/api/alims${qs(params)}`);
    let alims = asArray(data, 'alims').map(normalizeAlimCard);
    if (!outOfRangeOnly && radiusKm && Number(radiusKm) < 1000) {
      alims = alims.filter((a) => a.distanceKm === null || a.distanceKm <= Number(radiusKm));
    }
    return alims;
  },
  createAppointment: async (data) => request('/api/appointments', 'POST', data),
  markComplete: async (id, userId) => request(`/api/appointments/${id}/status`, 'PATCH',
    { userId: userId || 0, status: 'completed' }),
  updateStatus: async (id, status, userId) => request(`/api/appointments/${id}/status`, 'PATCH',
    { userId: userId || 0, status: String(status).toLowerCase() }),
  cancelAppointment: async (id, userId, reason) => request(`/api/appointments/${id}/status`, 'PATCH', {
    userId: userId || 0, status: 'cancelled',
    cancellationReason: reason || 'Cancelled from the AlimOnline app.',
  }),
  // Transfer = delegation on the new backend: substitute approves,
  // then customer approves, then the Alim changes.
  getTransferCandidates: async (appointmentId, alimId) => {
    const data = await request(`/api/delegations/service-candidates${qs({ appointmentId, alimId })}`);
    return asArray(data, 'candidates').map((c) => ({
      ...normalizeAlimCard(c),
      fullName: c.fullName || c.name,
      alimId: c.id ?? c.alimId,
    }));
  },
  transferAppointment: async (appointmentId, toAlimId, reason, fromAlimId) =>
    request(`/api/delegations/service${qs({ appointmentId, alimId: fromAlimId })}`, 'POST', {
      substituteAlimId: toAlimId,
      reason: reason || 'Transferred from the AlimOnline app.',
    }),
};

export const favoritesApi = {
  getForCustomer: async (customerId) => {
    const data = await request(`/api/favorites${qs({ customerId })}`);
    return asArray(data, 'favorites').map((f) => ({
      ...f,
      id: f.id ?? f.alimId,
      alimId: f.alimId ?? f.id,
      fullName: f.name || f.fullName, name: f.name || f.fullName,
    }));
  },
  add: async (customerId, alimId) => request(`/api/favorites/${alimId}`, 'POST', { customerId }),
  remove: async (customerId, alimId) => request(`/api/favorites/${alimId}${qs({ customerId })}`, 'DELETE'),
};

export const ratingsApi = {
  create: async (data) => request('/api/reviews', 'POST', {
    reviewerId: data.customerId ?? data.reviewerId,
    revieweeId: data.alimId ?? data.revieweeId,
    appointmentId: data.appointmentId,
    rating: data.rating,
    comment: data.comment ?? data.reviewText,
  }),
  createAlimFeedback: async (data) => request('/api/reviews', 'POST', {
    reviewerId: data.alimId ?? data.reviewerId,
    revieweeId: data.customerId ?? data.revieweeId,
    appointmentId: data.appointmentId,
    rating: data.rating,
    comment: data.comment ?? data.reviewText,
  }),
};

export const servicesApi = {
  getAll: async () => {
    const services = await backendServices();
    return services.map((s) => ({ ...s, serviceName: s.name, id: toOldServiceId(s.name) ?? s.id, backendId: s.id }));
  },
};

// --- Quran teaching ----------------------------------------------------
// New backend tracks ayah-level progress per enrollment and lesson
// sessions (Complete/Repeat per scheduled class). The ruku summary the
// screens use is derived here from completed ayahs + lesson sessions.
async function quranEnrollmentFor(studentId, enrollmentId, childId, teacherId) {
  const data = await request(`/api/quran/enrollments${qs({ studentId })}`).catch(() => []);
  const list = asArray(data, 'enrollments');
  if (enrollmentId) return list.find((e) => Number(e.id) === Number(enrollmentId)) || null;
  let pool = childId
    ? list.filter((e) => Number(e.childId) === Number(childId))
    : list;
  if (teacherId) {
    const byTeacher = pool.filter((e) => Number(e.teacherId) === Number(teacherId));
    if (byTeacher.length) pool = byTeacher;
  }
  return pool.find((e) => String(e.status).toLowerCase() === 'accepted') || pool[0] || null;
}
function summaryFromSessions(sessions, attendance) {
  const completed = new Set();
  const repeatCounts = {};
  let totalRepeats = 0;
  (sessions || []).forEach((s) => {
    let range = null;
    for (let overall = 1; overall <= TOTAL_RUKUS; overall += 1) {
      const r = rukuAyahRange(overall);
      if (r && r.startSurah === s.surahNumber && r.startAyah === s.startAyah) { range = r; break; }
    }
    if (!range) return;
    if (String(s.status).toLowerCase() === 'completed') completed.add(range.overall);
    else { repeatCounts[range.overall] = (repeatCounts[range.overall] || 0) + 1; totalRepeats += 1; }
  });
  const completedRukus = completed.size;
  // Current = first ruku not yet completed, so marking rukus out of
  // order (or re-marking one) still advances correctly instead of
  // assuming completions are exactly 1..N.
  let current = TOTAL_RUKUS;
  for (let overall = 1; overall <= TOTAL_RUKUS; overall += 1) {
    if (!completed.has(overall)) { current = overall; break; }
  }
  const juz = juzForRuku ? juzForRuku(current) : null;
  const present = (attendance || []).filter((a) => String(a.status).toLowerCase() === 'present').length;
  const absent = (attendance || []).filter((a) => String(a.status).toLowerCase() === 'absent').length;
  return {
    completedRukus,
    completedRukuNumbers: [...completed].sort((a, b) => a - b),
    totalRukus: TOTAL_RUKUS,
    remainingRukus: TOTAL_RUKUS - completedRukus,
    currentRukuOverall: current,
    currentJuz: juz?.juz ?? null,
    currentRukuInJuz: juz?.rukuInJuz ?? null,
    isComplete: completedRukus >= TOTAL_RUKUS,
    percentComplete: Math.round((completedRukus / TOTAL_RUKUS) * 1000) / 10,
    repeatCounts,
    totalRepeats,
    totalStudyDays: present + absent,
    absentDays: absent,
    presentLessons: present,
    estimatedStudyDaysRemaining: null,
    startDate: null,
    lastLessonDate: sessions?.[0]?.lessonDate || null,
    expectedCompletionDate: null,
  };
}
async function rukuSummary(studentId, teacherId, enrollmentId, childId) {
  const enrollment = await quranEnrollmentFor(studentId, enrollmentId, childId, teacherId).catch(() => null);
  const tid = teacherId || enrollment?.teacherId;
  const eid = enrollmentId || enrollment?.id;
  const [sessions, attendance] = await Promise.all([
    request(`/api/quran/lesson-sessions${qs({ studentId, teacherId: tid, enrollmentId: eid })}`).catch(() => []),
    request(`/api/quran/attendance${qs({ studentId, teacherId: tid, enrollmentId: eid })}`).catch(() => []),
  ]);
  const sessionRows = asArray(sessions, 'sessions');
  return {
    ...summaryFromSessions(sessionRows, asArray(attendance, 'attendance')),
    recentLessons: sessionRows.slice(0, 20).map((s, i) => ({
      ...s,
      id: s.id ?? `session-${eid}-${s.lessonDate || s.date || i}-${s.surahNumber ?? ''}-${s.startAyah ?? ''}`,
      date: s.lessonDate || s.date,
      lessonNote: normalizeLessonNote(s.lessonNote),
    })),
    teacherId: tid, enrollmentId: eid,
    childId: enrollment?.childId ?? childId ?? null,
    studentName: enrollment?.studentName, studentAge: enrollment?.studentAge,
    studentGender: enrollment?.studentGender, teacherName: enrollment?.teacherName,
    courseTypes: normalizeCourseTypes(enrollment?.courseTypes),
    customCourse: normalizeCustomCourse(enrollment?.customCourse),
  };
}

// --- Quran children (ek parent, kai bache) ---------------------------
// Ids hamesha dono naamon se rakho (id + childId / enrollmentId) taake
// kisi screen ki list key kabhi undefined na ho.
const normalizeChildEnrollment = (e) => (e ? {
  ...e,
  courseTypes: normalizeCourseTypes(e.courseTypes),
  customCourse: normalizeCustomCourse(e.customCourse),
  id: e.id ?? e.enrollmentId,
  enrollmentId: e.enrollmentId ?? e.id,
  attendance: (e.attendance || []).map((a, i) => ({
    ...a,
    id: a.id ?? `attendance-${e.enrollmentId ?? e.id}-${a.date || a.attendanceDate || i}`,
  })),
  recentSessions: (e.recentSessions || []).map((s, i) => ({
    ...s,
    lessonNote: normalizeLessonNote(s.lessonNote),
    id: s.id ?? `session-${e.enrollmentId ?? e.id}-${s.date || s.lessonDate || i}-${s.surahNumber ?? ''}-${s.startAyah ?? ''}`,
  })),
} : e);
const normalizeChild = (c) => (c ? {
  ...c,
  id: c.id ?? c.childId,
  childId: c.childId ?? c.id,
  isActive: c.isActive !== false,
  enrollments: (c.enrollments || []).map(normalizeChildEnrollment),
} : c);
export const childrenApi = {
  getChildren: async (parentId) =>
    asArray(await request(`/api/quran/children${qs({ parentId })}`), 'children').map(normalizeChild),
  addChild: async (parentId, child) =>
    normalizeChild(await request('/api/quran/children', 'POST', {
      parentId, name: child.name, age: Number(child.age), gender: child.gender,
    })),
  updateChild: async (parentId, childId, child) =>
    normalizeChild(await request(`/api/quran/children/${childId}${qs({ parentId })}`, 'PUT', {
      parentId, name: child.name, age: Number(child.age), gender: child.gender,
    })),
  // Soft delete: child becomes inactive, history is kept.
  deleteChild: async (parentId, childId) =>
    normalizeChild(await request(`/api/quran/children/${childId}${qs({ parentId })}`, 'DELETE')),
  reactivateChild: async (parentId, childId) =>
    normalizeChild(await request(`/api/quran/children/${childId}/reactivate${qs({ parentId })}`, 'POST')),
  getChildProfile: async (parentId, childId) => {
    const data = await request(`/api/quran/children/${childId}${qs({ parentId })}`);
    return {
      ...data,
      child: normalizeChild(data?.child),
      enrollments: (data?.enrollments || []).map(normalizeChildEnrollment),
    };
  },
  // Alim parent ki ID khole: parent + saare bache + har bache ki
  // is Alim ke saath enrollment/attendance/ruku details.
  getParentChildren: async (teacherId, parentId) => {
    const data = await request(`/api/quran/parents/${parentId}/children${qs({ teacherId })}`);
    return { ...data, children: (data?.children || []).map(normalizeChild) };
  },
};

export const teachingApi = {
  getTeachers: async (params = {}) => {
    const data = await request(`/api/quran/teachers${qs(params)}`);
    return asArray(data, 'teachers')
      .filter((t) => t.isAvailable !== false)
      .map((t) => ({
        ...t, id: t.id ?? t.alimId, alimId: t.alimId ?? t.id, name: t.fullName, qualification: t.education,
        isAvailable: t.isAvailable !== false, weekendOff: t.weekendOff === true,
      }));
  },
  getEnrollments: async (customerId) =>
    asArray(await request(`/api/quran/enrollments${qs({ studentId: customerId })}`).catch(() => []), 'enrollments')
      .map((e) => ({
        ...e, id: e.id ?? e.enrollmentId, enrollmentId: e.enrollmentId ?? e.id,
        courseTypes: normalizeCourseTypes(e.courseTypes),
        customCourse: normalizeCustomCourse(e.customCourse),
      })),
  getAttendanceForCustomer: async (customerId, enrollmentId, childId) => {
    const enrollment = await quranEnrollmentFor(customerId, enrollmentId, childId);
    if (!enrollment) return [];
    const data = await request(`/api/quran/attendance${qs({ studentId: customerId, teacherId: enrollment.teacherId, enrollmentId: enrollment.id })}`).catch(() => []);
    return asArray(data, 'attendance').map((a, i) => ({
      ...a,
      // Attendance row ki apni id; na ho to enrollment+date composite.
      // Pehle appointmentId set hi nahi hota tha, is liye QuranTeaching
      // FlatList ki har key "undefined" thi (duplicate-key warning).
      id: a.id ?? `attendance-${enrollment.id}-${a.attendanceDate || i}`,
      appointmentId: a.appointmentId ?? a.id
        ?? `attendance-${enrollment.id}-${a.attendanceDate || i}`,
      enrollmentId: a.enrollmentId ?? enrollment.id,
      attendanceStatus: a.status,
      alimName: enrollment.teacherName,
      date: a.attendanceDate,
      appointmentDate: a.attendanceDate,
      appointmentTime: enrollment.scheduleTime || a.scheduleTime || '',
    }));
  },
  getAttendanceForAlim: async (teacherId) => {
    const students = asArray(await request(`/api/quran/students${qs({ teacherId })}`).catch(() => []), 'students');
    return students.map((s, i) => ({
      id: s.enrollmentId ?? `student-${s.childId ?? s.studentId ?? i}`,
      appointmentId: s.enrollmentId ?? `student-${s.childId ?? s.studentId ?? i}`,
      enrollmentId: s.enrollmentId,
      customerId: s.studentId,
      parentId: s.parentId ?? s.studentId,
      parentName: s.parentName,
      childId: s.childId,
      studentName: s.studentName,
      studentAge: s.studentAge,
      studentGender: s.studentGender,
      courseTypes: normalizeCourseTypes(s.courseTypes),
      customCourse: normalizeCustomCourse(s.customCourse),
      presentCount: s.presentCount ?? 0,
      absentCount: s.absentCount ?? 0,
      attendancePercent: s.attendancePercent ?? null,
      customerName: s.studentName,
      scheduleDays: s.scheduleDays,
      status: 'accepted',
      attendanceStatus: s.todayAttendance
        ? String(s.todayAttendance).toLowerCase() : null,
      scheduleDays: s.scheduleDays || [],
    }));
  },
  getStudentProfile: async (teacherId, studentId, enrollmentId) => {
    const [summary, attendance] = await Promise.all([
      rukuSummary(studentId, teacherId, enrollmentId),
      request(`/api/quran/attendance${qs({ studentId, teacherId, enrollmentId })}`).catch(() => []),
    ]);
    const attendanceRows = asArray(attendance, 'attendance').map((a, i) => ({
      ...a,
      id: a.id ?? `attendance-${summary.enrollmentId}-${a.attendanceDate || i}`,
      appointmentId: a.appointmentId ?? a.id
        ?? `attendance-${summary.enrollmentId}-${a.attendanceDate || i}`,
      enrollmentId: a.enrollmentId ?? summary.enrollmentId,
      attendanceStatus: a.status,
      date: a.attendanceDate,
      appointmentDate: a.attendanceDate,
      appointmentTime: a.scheduleTime || '',
    }));
    return {
      studentId, teacherId, enrollmentId: summary.enrollmentId,
      childId: summary.childId, fullName: summary.studentName,
      studentAge: summary.studentAge, studentGender: summary.studentGender,
      courseTypes: summary.courseTypes || [],
      customCourse: summary.customCourse || '',
      rukuSummary: summary, attendance: attendanceRows,
      recentLessons: summary.recentLessons?.length ? summary.recentLessons : attendanceRows,
    };
  },
  updateAttendance: async (enrollmentId, teacherId, status, studentId) =>
    request(`/api/quran/attendance${qs({ teacherId })}`, 'POST', {
      studentId, enrollmentId, status,
      attendanceDate: new Date().toISOString().slice(0, 10),
    }),
  getQuranProgress: async (customerId, enrollmentId, childId) => rukuSummary(customerId, null, enrollmentId, childId),
  markQuranAyahRead: async () => { throw new Error('Use ruku lesson marking on the new backend.'); },
  getRukuSummary: async (customerId, teacherId, enrollmentId, childId) => rukuSummary(customerId, teacherId, enrollmentId, childId),
  // Lesson marking is teacher-submitted anytime (ayah-progress POST,
  // no scheduled-class window guard). Screens call this with
  // the student id; teacher id is resolved from the enrollment.
  markRukuComplete: async (studentId, rukuNumber, teacherId, enrollmentId, lessonNote) => {
    const summary = await rukuSummary(studentId, teacherId, enrollmentId);
    const overall = rukuNumber || summary.currentRukuOverall;
    const range = rukuAyahRange(overall);
    if (!range) throw new Error('Ruku not found.');
    await request(`/api/quran/ayah-progress${qs({ teacherId: summary.teacherId })}`, 'POST', {
      studentId, enrollmentId: summary.enrollmentId,
      surahNumber: range.startSurah, startAyah: range.startAyah, endSurahNumber: range.endSurah, endAyah: range.endAyah,
      progressType: 'Ruku', status: 'Complete',
      lessonNote: normalizeLessonNote(lessonNote) || undefined,
      lessonDate: new Date().toISOString().slice(0, 10),
    });
    return rukuSummary(studentId, teacherId, summary.enrollmentId);
  },
  repeatRuku: async (studentId, rukuNumber, teacherId, enrollmentId, lessonNote) => {
    const summary = await rukuSummary(studentId, teacherId, enrollmentId);
    const range = rukuAyahRange(rukuNumber);
    if (!range) throw new Error('Ruku not found.');
    await request(`/api/quran/ayah-progress${qs({ teacherId: summary.teacherId })}`, 'POST', {
      studentId, enrollmentId: summary.enrollmentId,
      surahNumber: range.startSurah, startAyah: range.startAyah, endSurahNumber: range.endSurah, endAyah: range.endAyah,
      progressType: 'Ruku', status: 'Repeat',
      lessonNote: normalizeLessonNote(lessonNote) || undefined,
      lessonDate: new Date().toISOString().slice(0, 10),
    });
    const updated = await rukuSummary(studentId, teacherId, summary.enrollmentId);
    return {
      rukuNumber,
      repeatCount: updated.repeatCounts[rukuNumber] || 0,
      totalRepeats: updated.totalRepeats,
      repeatCounts: updated.repeatCounts,
      summary: updated,
    };
  },
  // Parent transfers the child to another teacher; enrollment and
  // lesson/attendance history stay with the child.
  transferTeacher: async (enrollmentId, parentId, newTeacherId) =>
    request(`/api/quran/enrollments/${enrollmentId}/teacher`, 'PATCH', { parentId, newTeacherId }),
  // Parent edits the class schedule (days + time) of an enrollment.
  updateSchedule: async (enrollmentId, parentId, scheduleDays) =>
    request(`/api/quran/enrollments/${enrollmentId}/schedule`, 'PATCH', { parentId, scheduleDays }),
  // Add or edit the description note on an already-marked lesson.
  updateLessonNote: async (sessionId, teacherId, lessonNote) =>
    request(`/api/quran/lesson-sessions/${sessionId}/note${qs({ teacherId })}`, 'PUT', {
      lessonNote: normalizeLessonNote(lessonNote),
    }),
};

const weekdayOf = (slot) => {
  const raw = slot.dayOfWeek ?? slot.weekday ?? slot.day;
  if (typeof raw === 'number') return raw;
  return ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
    .indexOf(String(raw || '').toLowerCase());
};

export const availabilityApi = {
  getAvailabilityForAlim: async (alimId) => {
    const data = await request(`/api/alim-availability${qs({ alimId })}`);
    return asArray(data, 'slots').map((s) => ({
      ...s,
      availabilityId: s.id,
      alimId: s.alimUserId,
      dayOfWeek: s.weekday,
      startTime: s.startTime ? String(s.startTime).slice(0, 5) : null,
      endTime: s.endTime ? String(s.endTime).slice(0, 5) : null,
      startDateTime: s.startDateTime || null,
      endDateTime: s.endDateTime || null,
      isRecurring: s.isRecurring !== false,
      isBooked: s.isBooked === true,
      blockReason: s.blockReason || null,
      busyReason: s.busyReason || null,
    }));
  },
  getPrayerTimes: async (alimId) => {
    const card = await request(`/api/alims/${alimId}`);
    return { alimId, prayerTimes: normalizePrayerTimes(card?.prayerTimes), isAvailable: card?.isAvailable !== false, weekendOff: card?.weekendOff === true };
  },
  updatePrayerTimes: async (alimId, prayerTimes) => {
    const pt = prayerTimes || {};
    const start = (k) => pt[k]?.start || pt[k]?.from || null;
    const end = (k) => pt[k]?.end || pt[k]?.to || null;
    await request(`/api/alims/${alimId}`, 'PUT', {
      userId: alimId,
      fajrTime: start('fajr'), fajrEndTime: end('fajr'),
      dhuhrTime: start('zuhr'), dhuhrEndTime: end('zuhr'),
      jummahTime: start('jummah'), jummahEndTime: end('jummah'),
      asrTime: start('asr'), asrEndTime: end('asr'),
      maghribTime: start('maghrib'), maghribEndTime: end('maghrib'),
      ishaTime: start('isha'), ishaEndTime: end('isha'),
    });
    return { alimId, prayerTimes };
  },
  // New backend saves one recurring slot per POST and has no bulk
  // replace; delete existing recurring slots first, then add the grid.
  saveAvailability: async (data) => {
    const alimId = data.alimId;
    const existing = await availabilityApi.getAvailabilityForAlim(alimId).catch(() => []);
    for (const slot of existing.filter((s) => s.isRecurring)) {
      await request(`/api/alim-availability/${slot.id}${qs({ alimId })}`, 'DELETE').catch(() => null);
    }
    const results = [];
    for (const slot of data.availability || []) {
      results.push(await request('/api/alim-availability', 'POST', {
        alimId,
        alimUserId: alimId,
        weekday: weekdayOf(slot),
        dayOfWeek: weekdayOf(slot),
        startTime: slot.startTime,
        endTime: slot.endTime,
        isRecurring: true,
      }));
    }
    return results;
  },
  updateAvailability: async (id, data) => request('/api/alim-availability', 'POST', { ...data, isRecurring: true }),
  // Alim profile toggles: available / not available, weekend off.
  updateAvailabilityStatus: async (alimId, status) =>
    request(`/api/alims/${alimId}/availability-status`, 'PATCH', {
      isAvailable: status?.isAvailable,
      weekendOff: status?.weekendOff,
    }),
  // Next week: replace the date-specific available slots inside the
  // given week (blocks/unavailable periods are left untouched).
  saveDateAvailability: async (alimId, weekDates, slots) => {
    const dates = new Set((weekDates || []).map((day) => day.date || day));
    const existing = await availabilityApi.getAvailabilityForAlim(alimId).catch(() => []);
    for (const slot of existing.filter((s) => !s.isRecurring && !s.blockReason
      && dates.has(String(s.startDateTime || '').slice(0, 10)))) {
      await request(`/api/alim-availability/${slot.id}${qs({ alimId })}`, 'DELETE').catch(() => null);
    }
    const results = [];
    for (const slot of slots || []) {
      results.push(await request('/api/alim-availability', 'POST', {
        alimId, alimUserId: alimId, isRecurring: false,
        startDateTime: slot.startDateTime, endDateTime: slot.endDateTime,
      }));
    }
    return results;
  },
  deleteAvailability: async (id, alimId) => request(`/api/alim-availability/${id}${qs({ alimId })}`, 'DELETE'),
};

// New-backend features with no old screen yet, exposed for use.
export const notificationsApi = {
  getForUser: async (userId) => asArray(await request(`/api/notifications${qs({ userId })}`), 'notifications'),
};
export const delegationsApi = {
  incoming: async (alimId) => asArray(await request(`/api/delegations/incoming${qs({ alimId })}`), 'delegations'),
  outgoing: async (alimId) => asArray(await request(`/api/delegations/outgoing${qs({ alimId })}`), 'delegations'),
  forCustomer: async (customerId) => asArray(await request(`/api/delegations/customer${qs({ customerId })}`), 'delegations'),
  substituteDecision: async (id, alimId, decision) =>
    request(`/api/delegations/${id}/substitute${qs({ alimId })}`, 'PATCH', { decision }),
  customerDecision: async (id, customerId, decision) =>
    request(`/api/delegations/${id}/customer${qs({ customerId })}`, 'PATCH', { decision }),
};
export const reschedulesApi = {
  getForUser: async (userId) => asArray(await request(`/api/appointment-reschedules${qs({ userId })}`), 'reschedules'),
  create: async (data) => request('/api/appointment-reschedules', 'POST', data),
  decide: async (id, data) => request(`/api/appointment-reschedules/${id}`, 'PATCH', data),
};
