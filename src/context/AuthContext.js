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
      const result = await authApi.login(email, password);

      const profile = await authApi.getProfile(result.userId);

      setUser(profile);
      return profile;
    } catch (error) {
      console.error('❌ Login error:', error.message);
      throw error;
    }
  };

  const register = async registrationData => {
    try {
      const result = await authApi.register(registrationData);
      return result;
    } catch (error) {
      console.error('❌ Registration error:', error.message);
      throw error;
    }
  };

  const logout = () => {
    setUser(null);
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
            }
          : response;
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
