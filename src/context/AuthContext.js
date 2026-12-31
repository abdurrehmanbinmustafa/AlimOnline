import React, { createContext, useCallback, useEffect, useRef, useState } from 'react';
import { authApi, setAuthToken, setUnauthorizedHandler } from '../api/api';

// AsyncStorage persists the session across app restarts. It needs a native
// rebuild after `npm install`; until then (or if the native module is
// missing) every storage call falls back to in-memory only, so the app
// keeps working and simply asks for login again after a restart.
let AsyncStorage = null;
try {
  AsyncStorage = require('@react-native-async-storage/async-storage').default;
} catch (e) {
  AsyncStorage = null;
}

const SESSION_KEY = 'alimonline.session';

async function persistSession(session) {
  if (!AsyncStorage) {
    return;
  }
  try {
    if (session) {
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      await AsyncStorage.removeItem(SESSION_KEY);
    }
  } catch (e) {
    // Native module not linked yet: in-memory session only.
  }
}

async function loadPersistedSession() {
  if (!AsyncStorage) {
    return null;
  }
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

export const AuthContext = createContext({
  user: null,
  token: null,
  restoring: true,
  login: async () => {},
  register: async () => {},
  logout: () => {},
  updateProfile: async () => {},
  updateUserPrayerTimes: () => {},
});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [restoring, setRestoring] = useState(true);
  const userRef = useRef(null);
  userRef.current = user;
  const tokenRef = useRef(null);
  tokenRef.current = token;

  const clearSession = useCallback(() => {
    setAuthToken(null);
    setToken(null);
    setUser(null);
    persistSession(null);
  }, []);

  const startSession = useCallback(async (sessionToken, profile) => {
    setAuthToken(sessionToken);
    setToken(sessionToken);
    setUser(profile);
    await persistSession({ token: sessionToken, user: profile });
  }, []);

  // A 401 from any protected endpoint (expired/invalid token) logs out.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (userRef.current) {
        clearSession();
      }
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  // Restore a persisted session on app start and re-validate it.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const session = await loadPersistedSession();
      if (!cancelled && session?.token && session?.user?.userId) {
        setAuthToken(session.token);
        setToken(session.token);
        setUser(session.user);
        try {
          const profile = await authApi.getProfile(session.user.userId);
          if (!cancelled) {
            setUser(profile);
            persistSession({ token: session.token, user: profile });
          }
        } catch (e) {
          // 401 already cleared the session via the unauthorized handler;
          // other errors (offline) keep the restored session.
          if (e?.status === 401 && !cancelled) {
            clearSession();
          }
        }
      }
      if (!cancelled) {
        setRestoring(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  const login = async (email, password) => {
    try {
      const result = await authApi.login(email, password);
      if (!result?.token) {
        throw new Error('Login failed: server did not return a session token.');
      }
      // Token must be set before the (now protected) profile request.
      setAuthToken(result.token);
      const profile = await authApi.getProfile(result.userId);
      await startSession(result.token, profile);
      return profile;
    } catch (error) {
      setAuthToken(null);
      console.error('❌ Login error:', error.message);
      throw error;
    }
  };

  const register = async registrationData => {
    try {
      // The backend also returns a token on register, but the app flow
      // sends the user to the Login screen, so no session is started here.
      const result = await authApi.register(registrationData);
      return result;
    } catch (error) {
      console.error('❌ Registration error:', error.message);
      throw error;
    }
  };

  const logout = () => {
    // Cookie session on the common backend: tell the server too.
    authApi.logout().catch(() => {});
    clearSession();
  };

  const updateProfile = async updateData => {
    if (!user?.userId) {
      throw new Error('No user logged in');
    }
    try {
      const response =
        user.role?.toLowerCase() === 'alim'
          ? await authApi.updateAlimProfile(user.userId, updateData)
          : await authApi.updateProfile(user.userId, updateData);
      const updated =
        response?.user && response?.alim
          ? {
              ...user,
              ...response.user,
              alimId: response.alim.alimId,
              qualification: response.alim.qualification,
              fiqh: response.alim.selectedFiqh,
              serviceRadius: response.alim.serviceRadius,
              selectedServiceIds:
                response.selectedServiceIds ?? user.selectedServiceIds,
              prayerTimes:
                response.prayerTimes ??
                response.alim?.prayerTimes ??
                user.prayerTimes,
            }
          : response
            ? {
                ...response,
                prayerTimes: response.prayerTimes ?? user.prayerTimes,
              }
            : response;
      setUser(updated);
      if (token) {
        persistSession({ token, user: updated });
      }
      return updated;
    } catch (error) {
      console.error('❌ Update profile error:', error.message);
      throw error;
    }
  };

  // Namaz times auto-save from the profile (availabilityApi
  // .updatePrayerTimes) without a full profile save; keep the
  // signed-in user and the persisted session in step so Availability
  // marks those slots blocked right away and after an app restart.
  const updateUserPrayerTimes = prayerTimes => {
    if (!userRef.current) {
      return;
    }
    const updated = { ...userRef.current, prayerTimes };
    userRef.current = updated;
    setUser(updated);
    if (tokenRef.current) {
      persistSession({ token: tokenRef.current, user: updated });
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        restoring,
        login,
        register,
        logout,
        updateProfile,
        updateUserPrayerTimes,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
