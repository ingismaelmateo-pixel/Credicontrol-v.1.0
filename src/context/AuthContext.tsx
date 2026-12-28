import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  isSupabaseConfigured,
  mapSupabaseUser,
  supabase,
  type AppUser,
} from '../lib/supabase';
import { mapSupabaseAuthError } from '../utils/authValidation';

export interface SignInOptions {
  rememberSession?: boolean;
}

export interface AuthContextValue {
  user: AppUser | null;
  authReady: boolean;
  isDemoMode: false;
  isSupabaseConfigured: boolean;
  isPasswordRecovery: boolean;
  signInWithGoogle: (options?: SignInOptions) => Promise<boolean>;
  signInWithEmail: (
    email: string,
    password: string,
    options?: SignInOptions,
  ) => Promise<{ ok: boolean; error?: string; code?: string }>;
  registerWithEmail: (
    displayName: string,
    email: string,
    password: string,
  ) => Promise<{ ok: boolean; error?: string; requiresEmailConfirmation?: boolean }>;
  resetPassword: (email: string) => Promise<{ ok: boolean; error?: string }>;
  updatePassword: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  resendVerificationEmail: () => Promise<void>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const UNCONFIGURED_MSG =
  'Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY para conectar con Supabase.';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setUser(null);
      setAuthReady(true);
      return;
    }

    let active = true;

    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setUser(mapSupabaseUser(data.session?.user ?? null));
        setAuthReady(true);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setAuthReady(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      } else if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
      }
      setUser(mapSupabaseUser(session?.user ?? null));
      setAuthReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signInWithGoogle = useCallback(async (_options?: SignInOptions) => {
    if (!isSupabaseConfigured) {
      toast.error(UNCONFIGURED_MSG);
      return false;
    }
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/`,
        },
      });
      if (error) {
        const msg = mapSupabaseAuthError(error);
        if (msg) toast.error(msg);
        return false;
      }
      return false;
    } catch (err) {
      const msg = mapSupabaseAuthError(err);
      if (msg) toast.error(msg);
      return false;
    }
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string, _options?: SignInOptions) => {
      if (!isSupabaseConfigured) {
        return { ok: false, error: UNCONFIGURED_MSG, code: 'supabase_unconfigured' };
      }
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          return {
            ok: false,
            error: mapSupabaseAuthError(error),
            code: error.code || error.message,
          };
        }
        setUser(mapSupabaseUser(data.user));
        toast.success('Sesión iniciada correctamente.');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: mapSupabaseAuthError(err) };
      }
    },
    [],
  );

  const registerWithEmail = useCallback(
    async (displayName: string, email: string, password: string) => {
      if (!isSupabaseConfigured) {
        return { ok: false, error: UNCONFIGURED_MSG };
      }
      try {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/`,
            data: {
              full_name: displayName.trim(),
              name: displayName.trim(),
            },
          },
        });
        if (error) {
          return { ok: false, error: mapSupabaseAuthError(error) };
        }
        const requiresEmailConfirmation = !data.session;
        if (data.session?.user) {
          setUser(mapSupabaseUser(data.session.user));
          toast.success('Cuenta creada correctamente.');
        } else {
          toast.success('Cuenta creada. Revisa tu correo para confirmar tu cuenta.');
        }
        return { ok: true, requiresEmailConfirmation };
      } catch (err) {
        return { ok: false, error: mapSupabaseAuthError(err) };
      }
    },
    [],
  );

  const resetPassword = useCallback(async (email: string) => {
    if (!isSupabaseConfigured) {
      return { ok: false, error: UNCONFIGURED_MSG };
    }
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/recuperar-contrasena`,
      });
      if (error) {
        return { ok: false, error: mapSupabaseAuthError(error) };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapSupabaseAuthError(err) };
    }
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    if (!isSupabaseConfigured) {
      return { ok: false, error: UNCONFIGURED_MSG };
    }
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        return { ok: false, error: mapSupabaseAuthError(error) };
      }
      setIsPasswordRecovery(false);
      toast.success('Contraseña actualizada correctamente.');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapSupabaseAuthError(err) };
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!isSupabaseConfigured || !user?.email) return;
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: user.email,
        options: {
          emailRedirectTo: `${window.location.origin}/`,
        },
      });
      if (error) {
        toast.error(mapSupabaseAuthError(error));
        return;
      }
      toast.success('Correo de verificación reenviado.');
    } catch (err) {
      toast.error(mapSupabaseAuthError(err));
    }
  }, [user?.email]);

  const refreshUser = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error) throw error;
      const mapped = mapSupabaseUser(data.user);
      setUser(mapped);
      if (mapped?.emailVerified) {
        toast.success('Correo verificado. Ya puedes sincronizar tus datos en Supabase.');
      } else {
        toast.info('Tu correo aún aparece sin verificar. Revisa tu bandeja o spam.');
      }
    } catch {
      toast.error('No se pudo actualizar el estado de tu cuenta.');
    }
  }, []);

  const logout = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setUser(null);
      return;
    }
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setUser(null);
      setIsPasswordRecovery(false);
      toast.success('Sesión cerrada.');
    } catch {
      toast.error('No se pudo cerrar la sesión.');
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      isDemoMode: false,
      isSupabaseConfigured,
      isPasswordRecovery,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      resetPassword,
      updatePassword,
      resendVerificationEmail,
      refreshUser,
      logout,
    }),
    [
      user,
      authReady,
      isPasswordRecovery,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      resetPassword,
      updatePassword,
      resendVerificationEmail,
      refreshUser,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe utilizarse dentro de AuthProvider');
  return ctx;
}
