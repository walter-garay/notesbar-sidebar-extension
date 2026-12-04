import { useCallback, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { extensionStorage } from '../lib/storage';

const CACHED_USER_KEY = 'notesbar-cached-user';

interface AuthActionResult {
  error: string | null;
  info?: string | null;
}

function toFriendlyAuthError(message: string): string {
  const lower = message.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Correo o contraseña incorrectos.';
  }
  if (lower.includes('user already registered')) {
    return 'Este correo ya tiene una cuenta.';
  }
  if (lower.includes('password should be at least')) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (lower.includes('invalid email') || lower.includes('unable to validate email')) {
    return 'Escribe un correo válido.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Confirma tu correo antes de iniciar sesión.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Demasiados intentos. Espera un momento e inténtalo de nuevo.';
  }

  return 'No se pudo completar la acción. Inténtalo de nuevo.';
}

async function saveCachedUser(user: User | null): Promise<void> {
  try {
    if (user) {
      await extensionStorage.setItem(CACHED_USER_KEY, JSON.stringify(user));
    } else {
      await extensionStorage.removeItem(CACHED_USER_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

async function loadCachedUser(): Promise<User | null> {
  try {
    const raw = await extensionStorage.getItem(CACHED_USER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [cachedUser, setCachedUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function initAuth() {
      const storedUser = await loadCachedUser();
      if (mounted && storedUser) {
        setCachedUser(storedUser);
      }

      try {
        const { data } = await supabase.auth.getSession();
        if (!mounted) return;

        if (data.session?.user) {
          setSession(data.session);
          setCachedUser(data.session.user);
          await saveCachedUser(data.session.user);
        } else if (navigator.onLine && !storedUser) {
          setSession(null);
        }
      } catch {
        // Offline or network error: keep cachedUser so user stays signed in locally
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    void initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;

      if (event === 'SIGNED_OUT') {
        setSession(null);
        setCachedUser(null);
        void saveCachedUser(null);
        setLoading(false);
        return;
      }

      if (nextSession?.user) {
        setSession(nextSession);
        setCachedUser(nextSession.user);
        void saveCachedUser(nextSession.user);
      }
      setLoading(false);
    });

    const handleOnline = () => {
      void supabase.auth.getSession().then(({ data }) => {
        if (!mounted) return;
        if (data.session?.user) {
          setSession(data.session);
          setCachedUser(data.session.user);
          void saveCachedUser(data.session.user);
        }
      });
    };

    window.addEventListener('online', handleOnline);

    return () => {
      mounted = false;
      subscription.unsubscribe();
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        return { error: toFriendlyAuthError(error.message) };
      }

      if (data.user) {
        setCachedUser(data.user);
        await saveCachedUser(data.user);
      }
      return { error: null };
    },
    [],
  );

  const signUp = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });

      if (error) {
        return { error: toFriendlyAuthError(error.message) };
      }

      if (!data.session) {
        return {
          error: null,
          info: 'Cuenta creada. Revisa tu correo para confirmarla antes de entrar.',
        };
      }

      if (data.user) {
        setCachedUser(data.user);
        await saveCachedUser(data.user);
      }

      return { error: null };
    },
    [],
  );

  const signOut = useCallback(async (): Promise<void> => {
    setSession(null);
    setCachedUser(null);
    await saveCachedUser(null);
    try {
      await supabase.auth.signOut();
    } catch {
      // Allow local sign out even if offline
    }
  }, []);

  const user: User | null = session?.user ?? cachedUser;

  return {
    session,
    user,
    loading,
    signIn,
    signUp,
    signOut,
  };
}
