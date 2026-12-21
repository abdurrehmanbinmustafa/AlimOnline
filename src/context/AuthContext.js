import React, { createContext, useState } from 'react';
import { authApi } from '../api/api';

export const AuthContext = createContext({
  user: null,
  login: async () => {},
  register: async () => {},
  logout: () => {},
  updateProfile: async () => {},
});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);

  const login = async (email, password) => {
    try {
      console.log('🔐 Login attempt:', email);
      const result = await authApi.login(email, password);
      console.log('✅ Login response:', result);

      console.log('📍 Fetching profile for userId:', result.userId);
      const profile = await authApi.getProfile(result.userId);
      console.log('✅ Profile fetched:', profile);

      setUser(profile);
      console.log('✅ User state updated');
      return profile;
    } catch (error) {
      console.error('❌ Login error:', error.message);
      throw error;
    }
  };

  const register = async registrationData => {
    try {
      console.log('📝 Register attempt:', registrationData.email);
      const result = await authApi.register(registrationData);
      console.log('✅ Registration response:', result);
      return result;
    } catch (error) {
      console.error('❌ Registration error:', error.message);
      throw error;
    }
  };

  const logout = () => {
    console.log('🔓 Logging out');
    setUser(null);
  };

  const updateProfile = async updateData => {
    if (!user?.userId) {
      throw new Error('No user logged in');
    }
    try {
      console.log('✏️ Updating profile for userId:', user.userId);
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
            }
          : response;
      console.log('✅ Profile updated:', updated);
      setUser(updated);
      return updated;
    } catch (error) {
      console.error('❌ Update profile error:', error.message);
      throw error;
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, login, register, logout, updateProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
};
