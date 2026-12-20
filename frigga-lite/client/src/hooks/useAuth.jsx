import { createContext, useContext, useState } from 'react';
import { api } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('frigga_user');
    return raw ? JSON.parse(raw) : null;
  });

  const saveSession = (nextUser, token) => {
    localStorage.setItem('frigga_token', token);
    localStorage.setItem('frigga_user', JSON.stringify(nextUser));
    setUser(nextUser);
  };

  const login = async (credentials) => {
    const { data } = await api.post('/auth/login', credentials);
    saveSession(data.data.user, data.data.token);
    return data.data.user;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    saveSession(data.data.user, data.data.token);
    return data.data.user;
  };

  const logout = () => {
    localStorage.removeItem('frigga_token');
    localStorage.removeItem('frigga_user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: Boolean(user), login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
