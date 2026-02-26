import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export interface User {
  id: string;
  email: string;
  name: string | null;
}

export interface SpaceProfile {
  id: string;
  userId: string;
  spaceName: string;
  slug: string;
  displayName: string | null;
  companyRole: string | null;
  bio: string | null;
  colorPrimary: string;
  colorSecondary: string;
  colorAccent: string;
  createdAt: string;
  updatedAt: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  spaceProfile: SpaceProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name?: string) => Promise<void>;
  logout: () => void;
  refreshSpace: () => Promise<void>;
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
  setSpaceProfile: React.Dispatch<React.SetStateAction<SpaceProfile | null>>;
}

const AuthContext = createContext<AuthContextType | null>(null);
const TOKEN_KEY = 'vibe_space_token';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [spaceProfile, setSpaceProfile] = useState<SpaceProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const authFetch = useCallback(async (url: string, options: RequestInit = {}): Promise<Response> => {
    const currentToken = localStorage.getItem(TOKEN_KEY);
    const headers = new Headers(options.headers);
    if (currentToken) headers.set('Authorization', `Bearer ${currentToken}`);
    return fetch(url, { ...options, headers });
  }, []);

  const refreshSpace = useCallback(async () => {
    const currentToken = localStorage.getItem(TOKEN_KEY);
    if (!currentToken) return;
    try {
      const res = await fetch('/api/space/me', { headers: { Authorization: `Bearer ${currentToken}` } });
      if (res.ok) {
        const data = await res.json();
        setSpaceProfile(data);
      } else {
        setSpaceProfile(null);
      }
    } catch {
      setSpaceProfile(null);
    }
  }, []);

  useEffect(() => {
    if (!token) { setIsLoading(false); return; }
    (async () => {
      try {
        const res = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } });
        if (res.ok) {
          const data = await res.json();
          setUser(data.user);
          const spaceRes = await fetch('/api/space/me', { headers: { Authorization: `Bearer ${token}` } });
          if (spaceRes.ok) {
            const spaceData = await spaceRes.json();
            setSpaceProfile(spaceData);
          }
        } else {
          localStorage.removeItem(TOKEN_KEY);
          setToken(null);
        }
      } catch {
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
      } finally {
        setIsLoading(false);
      }
    })();
  }, [token]);

  const login = async (email: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error ?? 'Login failed');
    }
    const data = await res.json();
    localStorage.setItem(TOKEN_KEY, data.token);
    setToken(data.token);
    setUser(data.user);
    const spaceRes = await fetch('/api/space/me', { headers: { Authorization: `Bearer ${data.token}` } });
    if (spaceRes.ok) setSpaceProfile(await spaceRes.json());
  };

  const register = async (email: string, password: string, name?: string) => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name }),
    });
    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error ?? 'Registration failed');
    }
    const data = await res.json();
    localStorage.setItem(TOKEN_KEY, data.token);
    setToken(data.token);
    setUser(data.user);
    setSpaceProfile(null);
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setSpaceProfile(null);
  };

  return (
    <AuthContext.Provider value={{
      user, token, spaceProfile, isLoading, isAuthenticated: !!user,
      login, register, logout, refreshSpace, authFetch, setSpaceProfile,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
