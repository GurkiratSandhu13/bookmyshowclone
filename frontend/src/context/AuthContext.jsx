import React, { createContext, useState, useEffect, useContext } from 'react';
import api from '../api/axios';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Load persisted session
    const savedToken = localStorage.getItem('bms_token');
    const savedUser = localStorage.getItem('bms_user');
    if (savedToken && savedUser) {
      setToken(savedToken);
      try {
        setUser(JSON.parse(savedUser));
      } catch (err) {
        console.error('Error parsing saved user details:', err);
      }
    }
    setLoading(false);
  }, []);

  const login = async (email, password) => {
    try {
      const response = await api.post('/auth/login', { email, password });
      const { accessToken, refreshToken, user: userData } = response.data;
      
      // Save tokens and user info
      setToken(accessToken);
      setUser(userData);
      localStorage.setItem('bms_token', accessToken);
      localStorage.setItem('bms_user', JSON.stringify(userData));
      if (refreshToken) {
        localStorage.setItem('bms_refresh_token', refreshToken);
      }
      return { success: true };
    } catch (err) {
      const errMsg = err.response?.data?.error || err.message || 'Login failed';
      return { success: false, error: errMsg };
    }
  };

  const register = async (name, email, password) => {
    try {
      const response = await api.post('/auth/register', { name, email, password });
      const { accessToken, refreshToken, user: userData } = response.data;
      
      // Save session info
      setToken(accessToken);
      setUser(userData);
      localStorage.setItem('bms_token', accessToken);
      localStorage.setItem('bms_user', JSON.stringify(userData));
      if (refreshToken) {
        localStorage.setItem('bms_refresh_token', refreshToken);
      }
      return { success: true };
    } catch (err) {
      const errMsg = err.response?.data?.error || err.message || 'Registration failed';
      return { success: false, error: errMsg };
    }
  };

  const logout = async () => {
    try {
      const rToken = localStorage.getItem('bms_refresh_token');
      if (rToken) {
        await api.post('/auth/logout', { refreshToken: rToken });
      }
    } catch (err) {
      console.warn('Backend logout failed or user was already unauthorized:', err.message);
    } finally {
      // Clear local state
      setToken(null);
      setUser(null);
      localStorage.removeItem('bms_token');
      localStorage.removeItem('bms_user');
      localStorage.removeItem('bms_refresh_token');
    }
  };

  const isAdmin = user?.role === 'admin';

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, isAdmin }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
