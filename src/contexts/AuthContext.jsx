import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, setInMemoryAuthToken } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiFetch('/api/auth/me');
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email, password) => {
    const data = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setInMemoryAuthToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const register = async (name, email, password) => {
    const data = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    setInMemoryAuthToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const claimInitialAdmin = async (name, email, password) => {
    const data = await apiFetch('/api/auth/claim-admin', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    setInMemoryAuthToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setInMemoryAuthToken(null);
      setUser(null);
    }
  };

  const updateName = async (name) => {
    const data = await apiFetch('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    });
    setUser(data.user);
  };

  const changePassword = async (currentPassword, newPassword) => {
    const data = await apiFetch('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (data.token) {
      setInMemoryAuthToken(data.token);
    }
    return data;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        claimInitialAdmin,
        logout,
        updateName,
        changePassword,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
