'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiFetch, safeJson } from './api';

export interface AuthUser {
  id: string;
  email: string;
  nama_user: string;
  no_hp: string | null;
  alamat: string | null;
  role: string;
  avatar_url: string | null;
  created_at?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  role: string | null;
  loading: boolean;
  refreshUser: () => Promise<AuthUser | null>;
  logout: () => Promise<void>;
  setUserDirect: (user: AuthUser | null) => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  role: null,
  loading: true,
  refreshUser: async () => null,
  logout: async () => {},
  setUserDirect: () => {},
});

const AUTH_CHANNEL = 'dapoerdjawa-auth';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const broadcastAuth = useCallback((type: 'login' | 'logout' | 'update') => {
    try {
      channelRef.current?.postMessage({ type });
    } catch {
      // Ignore BroadcastChannel errors
    }
  }, []);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const res = await apiFetch('/auth/me', { method: 'GET' }, 10000);
      if (!res.ok) {
        setUser(null);
        return null;
      }
      const data = await safeJson<{ user?: AuthUser }>(res, {});
      const u = data.user ?? null;
      setUser(u);
      return u;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const setUserDirect = useCallback(
    (nextUser: AuthUser | null) => {
      setUser(nextUser);
      setLoading(false);
      queryClient.invalidateQueries({ queryKey: ['cartCount'] });
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      broadcastAuth(nextUser ? 'login' : 'logout');
    },
    [queryClient, broadcastAuth],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' }, 8000);
    } catch {
      // Clear local state regardless
    }
    setUser(null);
    queryClient.clear();
    broadcastAuth('logout');
  }, [queryClient, broadcastAuth]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshUser();
    }, 0);

    const handleAuthExpired = () => {
      setUser((prev) => (prev ? null : prev));
      setLoading(false);
    };
    window.addEventListener('dd-auth-expired', handleAuthExpired);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(AUTH_CHANNEL);
        channelRef.current = channel;
        channel.onmessage = (ev) => {
          if (ev.data?.type === 'logout') {
            setUser(null);
            queryClient.clear();
          } else {
            void refreshUser();
          }
        };
      } catch {
        // ignore
      }
    }

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('dd-auth-expired', handleAuthExpired);
      if (channelRef.current === channel) {
        channelRef.current = null;
      }
      channel?.close();
    };
  }, [refreshUser, queryClient]);

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role ?? null,
        loading,
        refreshUser,
        logout,
        setUserDirect,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
