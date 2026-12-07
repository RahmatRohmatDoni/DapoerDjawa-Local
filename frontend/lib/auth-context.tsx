'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import type { User } from '@supabase/supabase-js';

interface AuthState {
  user: User | null;
  role: string | null;
  loading: boolean;
}

const AuthContext = createContext<AuthState>({ user: null, role: null, loading: true });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, role: null, loading: true });

  const fetchRole = useCallback(async (userId: string) => {
    try {
      const { data } = await supabase.from('users').select('role').eq('id_user', userId).maybeSingle();
      return data?.role || 'user';
    } catch {
      return 'user';
    }
  }, []);

  useEffect(() => {
    let active = true;

    const init = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!active) return;
        if (session?.user) {
          const role = await fetchRole(session.user.id);
          if (active) setState({ user: session.user, role, loading: false });
        } else {
          setState({ user: null, role: null, loading: false });
        }
      } catch {
        if (active) setState({ user: null, role: null, loading: false });
      }
    };
    void init();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!active) return;
      if (session?.user) {
        const role = await fetchRole(session.user.id);
        if (active) setState({ user: session.user, role, loading: false });
      } else {
        setState({ user: null, role: null, loading: false });
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [fetchRole]);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
