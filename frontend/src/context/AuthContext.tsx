import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiRequest, setCsrfToken } from '../api/client';
import { AdminUser } from '../types';

export interface LoginResult {
  requiresOtp?: boolean;
  challengeId?: string;
  maskedWhatsapp?: string;
  expiresInSeconds?: number;
}

interface AuthContextValue {
  loading: boolean;
  needsSetup: boolean;
  authenticated: boolean;
  user: AdminUser | null;
  refreshAuth: () => Promise<void>;
  login: (email: string, password: string) => Promise<LoginResult>;
  verifyOtp: (challengeId: string, otpCode: string) => Promise<void>;
  setupAdmin: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [user, setUser] = useState<AdminUser | null>(null);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await apiRequest<{
        needsSetup: boolean;
        authenticated: boolean;
        user: AdminUser | null;
        csrfToken: string | null;
      }>('/api/auth/status');
      setNeedsSetup(res.needsSetup);
      setAuthenticated(res.authenticated);
      setUser(res.user);
      setCsrfToken(res.csrfToken);
    } catch {
      setAuthenticated(false);
      setUser(null);
      setCsrfToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const login = async (email: string, password: string): Promise<LoginResult> => {
    const res = await apiRequest<{
      requiresOtp?: boolean;
      challengeId?: string;
      maskedWhatsapp?: string;
      expiresInSeconds?: number;
      user?: AdminUser;
      csrfToken?: string;
    }>('/api/auth/login', {
      method: 'POST',
      json: { email, password },
    });

    if (res.requiresOtp && res.challengeId) {
      return {
        requiresOtp: true,
        challengeId: res.challengeId,
        maskedWhatsapp: res.maskedWhatsapp,
        expiresInSeconds: res.expiresInSeconds,
      };
    }

    if (res.user && res.csrfToken) {
      setUser(res.user);
      setAuthenticated(true);
      setNeedsSetup(false);
      setCsrfToken(res.csrfToken);
    }
    return { requiresOtp: false };
  };

  const verifyOtp = async (challengeId: string, otpCode: string) => {
    const res = await apiRequest<{ user: AdminUser; csrfToken: string }>('/api/auth/verify-otp', {
      method: 'POST',
      json: { challengeId, otpCode },
    });
    setUser(res.user);
    setAuthenticated(true);
    setNeedsSetup(false);
    setCsrfToken(res.csrfToken);
  };

  const setupAdmin = async (name: string, email: string, password: string) => {
    const res = await apiRequest<{ user: AdminUser; csrfToken: string }>('/api/auth/setup', {
      method: 'POST',
      json: { name, email, password },
    });
    setUser(res.user);
    setAuthenticated(true);
    setNeedsSetup(false);
    setCsrfToken(res.csrfToken);
  };

  const logout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
      setAuthenticated(false);
      setCsrfToken(null);
      if (window.location.pathname !== '/admin' && window.location.pathname !== '/admin/') {
        window.history.replaceState(null, '', '/admin');
      }
    }
  };

  return (
    <AuthContext.Provider value={{ loading, needsSetup, authenticated, user, refreshAuth, login, verifyOtp, setupAdmin, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
