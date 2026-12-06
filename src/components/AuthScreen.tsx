import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Loader2, StickyNote } from 'lucide-react';

interface AuthScreenProps {
  onSignIn: (
    email: string,
    password: string,
  ) => Promise<{ error: string | null }>;
  onSignUp: (
    email: string,
    password: string,
  ) => Promise<{ error: string | null; info?: string | null }>;
}

type AuthMode = 'signin' | 'signup';

export function AuthScreen({ onSignIn, onSignUp }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setInfo(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!email.trim() || !password) {
      setError('Completa tu correo y contraseña.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const result = await onSignIn(email, password);
        if (result.error) setError(result.error);
      } else {
        const result = await onSignUp(email, password);
        if (result.error) setError(result.error);
        if (result.info) setInfo(result.info);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-full flex-col items-center justify-center bg-[#f8f9fb] px-5 py-8 dark:bg-[#1c1e24]">
      <div className="w-full max-w-[320px] animate-fade-slide-up">
        {/* Brand header */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-600 shadow-xs transition-transform duration-300 hover:scale-105 dark:bg-blue-400/15 dark:text-blue-400">
            <StickyNote className="h-5 w-5" strokeWidth={2} />
          </div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-800 dark:text-[#e6e8ee]">
            Notesbar
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#9aa1b2]">
            Tus notas siempre a mano
          </p>
        </div>

        {/* Auth card */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#323642] dark:bg-[#252830]">
          {/* Smooth segmented toggle */}
          <div className="relative mb-5 grid grid-cols-2 rounded-xl bg-slate-100/90 p-1 dark:bg-[#1c1e24]">
            <div
              className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg bg-white shadow-xs transition-transform duration-250 ease-out dark:bg-[#2f3340] ${
                mode === 'signup' ? 'translate-x-full' : 'translate-x-0'
              }`}
            />
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className={`relative z-10 rounded-lg py-1.5 text-xs font-medium transition-colors duration-200 ${
                mode === 'signin'
                  ? 'text-slate-800 dark:text-[#e6e8ee]'
                  : 'text-slate-500 hover:text-slate-700 dark:text-[#9aa1b2] dark:hover:text-[#e6e8ee]'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`relative z-10 rounded-lg py-1.5 text-xs font-medium transition-colors duration-200 ${
                mode === 'signup'
                  ? 'text-slate-800 dark:text-[#e6e8ee]'
                  : 'text-slate-500 hover:text-slate-700 dark:text-[#9aa1b2] dark:hover:text-[#e6e8ee]'
              }`}
            >
              Crear cuenta
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-[#c5cad6]"
              >
                Correo
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                disabled={submitting}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 transition-all duration-200 focus:border-blue-500 focus:bg-white focus:ring-3 focus:ring-blue-500/15 focus:outline-none disabled:opacity-60 dark:border-[#363b48] dark:bg-[#1f2229] dark:text-[#e6e8ee] dark:placeholder:text-[#7c8396] dark:focus:border-blue-400 dark:focus:bg-[#252830]"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-[#c5cad6]"
              >
                Contraseña
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={
                    mode === 'signin' ? 'current-password' : 'new-password'
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  disabled={submitting}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pr-9 pl-3 text-sm text-slate-800 placeholder:text-slate-400 transition-all duration-200 focus:border-blue-500 focus:bg-white focus:ring-3 focus:ring-blue-500/15 focus:outline-none disabled:opacity-60 dark:border-[#363b48] dark:bg-[#1f2229] dark:text-[#e6e8ee] dark:placeholder:text-[#7c8396] dark:focus:border-blue-400 dark:focus:bg-[#252830]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
                  }
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 transition-colors hover:text-slate-600"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="animate-soft-pop rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-600"
              >
                {error}
              </p>
            )}

            {info && (
              <p
                role="status"
                className="animate-soft-pop rounded-xl bg-blue-50 px-3 py-2 text-xs text-blue-700"
              >
                {info}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-all duration-200 hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {mode === 'signin' ? 'Entrar' : 'Crear cuenta'}
              </span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
