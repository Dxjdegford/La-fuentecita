import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, User } from 'lucide-react';
import { AppUser } from '../types/operations';
import {
  getAuthStatus,
  loginWithPassword,
  setupInitialAdmin,
} from '../services/appAuth';
import { BrandLogo } from './BrandLogo';

interface LoginViewProps {
  isCheckingSession: boolean;
  authError: string | null;
  onAuthenticated: (user: AppUser) => void;
  onClearError: () => void;
}

export function LoginView({
  isCheckingSession,
  authError,
  onAuthenticated,
  onClearError,
}: LoginViewProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [initialized, setInitialized] = useState(true);
  const [envAdminConfigured, setEnvAdminConfigured] = useState(false);

  // Login / Setup fields
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setStatusLoading(true);
    getAuthStatus()
      .then((status) => {
        if (!active) return;
        setInitialized(status.initialized);
        setEnvAdminConfigured(status.envAdminConfigured);
      })
      .catch((err) => {
        if (!active) return;
        setLocalError(
          err instanceof Error
            ? err.message
            : 'No se pudo verificar el estado de autenticación del servidor.'
        );
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const displayError = localError || authError;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();
    setIsSubmitting(true);
    try {
      const user = await loginWithPassword(username.trim(), password);
      onAuthenticated(user);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'No se pudo iniciar sesión.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();

    if (password !== confirmPassword) {
      setLocalError('Las contraseñas no coinciden.');
      return;
    }

    setIsSubmitting(true);
    try {
      const adminUser = await setupInitialAdmin({
        username: username.trim(),
        displayName: displayName.trim(),
        password,
      });
      onAuthenticated(adminUser);
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : 'No se pudo crear la cuenta administradora inicial.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#fbf9f2] px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-[#e4dec3] bg-[#fcfbf7] p-8 elevation-card sm:p-9">
        <div className="flex items-center gap-3.5">
          <BrandLogo size={56} />
          <div>
            <p className="font-heritage text-xl font-semibold text-[#1b1c18]">
              La fuentecita
            </p>
            <p className="text-xs text-[#444840]">
              Panel Administrativo · Cocina Tradicional
            </p>
          </div>
        </div>

        {isCheckingSession || statusLoading ? (
          <div className="mt-8 space-y-4">
            <div className="h-7 w-48 animate-pulse rounded bg-[#f0eee7]" />
            <div className="h-12 w-full animate-pulse rounded-lg bg-[#f0eee7]" />
            <div className="h-12 w-full animate-pulse rounded-lg bg-[#f0eee7]" />
          </div>
        ) : !initialized ? (
          <>
            <h1 className="mt-7 font-heritage text-3xl font-semibold text-[#1b1c18]">
              Configuración Inicial
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#444840]">
              Crea la cuenta administradora principal de *La fuentecita* para proteger el acceso al panel, datos de pago y usuarios.
            </p>

            <div className="mt-5 flex items-start gap-3 rounded-2xl border border-[#e4dec3] bg-[#f6f4ed] p-4">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#334529]" />
              <p className="text-xs leading-relaxed text-[#444840]">
                Esta configuración se realiza una sola vez. Después podrás crear cuentas adicionales para gerentes y operadores.
              </p>
            </div>

            {displayError && (
              <div className="mt-4 rounded-xl border border-[#a83b2e]/30 bg-[#ffdad6]/60 px-4 py-3 text-sm text-[#93000a]">
                {displayError}
              </div>
            )}

            <form onSubmit={handleSetupAdmin} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="setup-username"
                  className="block text-xs font-semibold text-[#1b1c18]"
                >
                  Usuario administrador
                </label>
                <div className="relative mt-1.5">
                  <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#74786f]" />
                  <input
                    id="setup-username"
                    type="text"
                    required
                    minLength={3}
                    maxLength={32}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Ej. admin"
                    autoComplete="username"
                    className="min-h-[46px] w-full rounded-xl border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] py-2.5 pr-3.5 pl-10 text-sm text-[#1b1c18] outline-none focus:border-[#334529]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="setup-display-name"
                  className="block text-xs font-semibold text-[#1b1c18]"
                >
                  Nombre completo
                </label>
                <input
                  id="setup-display-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ej. Dirección General"
                  className="mt-1.5 min-h-[46px] w-full rounded-xl border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm text-[#1b1c18] outline-none focus:border-[#334529]"
                />
              </div>

              <div>
                <label
                  htmlFor="setup-password"
                  className="block text-xs font-semibold text-[#1b1c18]"
                >
                  Contraseña (mínimo 6 caracteres)
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#74786f]" />
                  <input
                    id="setup-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    className="min-h-[46px] w-full rounded-xl border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] py-2.5 pr-11 pl-10 text-sm text-[#1b1c18] outline-none focus:border-[#334529]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#74786f] hover:text-[#1b1c18]"
                    aria-label={
                      showPassword ? 'Ocultar contraseña' : 'Ver contraseña'
                    }
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="setup-confirm-password"
                  className="block text-xs font-semibold text-[#1b1c18]"
                >
                  Confirmar contraseña
                </label>
                <input
                  id="setup-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  maxLength={128}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  className="mt-1.5 min-h-[46px] w-full rounded-xl border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm text-[#1b1c18] outline-none focus:border-[#334529]"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[48px] w-full rounded-xl bg-[#334529] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#27361f] disabled:opacity-60"
              >
                {isSubmitting
                  ? 'Creando cuenta administradora...'
                  : 'Crear Administrador y Entrar'}
              </button>
            </form>
          </>
        ) : (
          <>
            <h1 className="mt-7 font-heritage text-3xl font-semibold text-[#1b1c18]">
              Iniciar Sesión
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#444840]">
              Ingresa con tu usuario y contraseña para administrar ventas, inventario, datos de pago QR/NFC y conectar tus hojas de Google.
            </p>

            {envAdminConfigured && (
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#e4dec3] bg-[#f6f4ed] p-3.5 text-xs text-[#444840]">
                <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-[#334529]" />
                <span>
                  El acceso de administrador principal está protegido por variable de entorno del servidor.
                </span>
              </div>
            )}

            {displayError && (
              <div className="mt-4 rounded-xl border border-[#a83b2e]/30 bg-[#ffdad6]/60 px-4 py-3 text-sm text-[#93000a]">
                {displayError}
              </div>
            )}

            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="login-username"
                  className="block text-xs font-semibold text-[#1b1c18]"
                >
                  Usuario
                </label>
                <div className="relative mt-1.5">
                  <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#74786f]" />
                  <input
                    id="login-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Ej. admin"
                    autoComplete="username"
                    className="min-h-[46px] w-full rounded-xl border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] py-2.5 pr-3.5 pl-10 text-sm text-[#1b1c18] outline-none focus:border-[#334529]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-[#1b1c18]"
                >
                  Contraseña
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#74786f]" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="min-h-[46px] w-full rounded-xl border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] py-2.5 pr-11 pl-10 text-sm text-[#1b1c18] outline-none focus:border-[#334529]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#74786f] hover:text-[#1b1c18]"
                    aria-label={
                      showPassword ? 'Ocultar contraseña' : 'Ver contraseña'
                    }
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[48px] w-full rounded-xl bg-[#334529] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#27361f] disabled:opacity-60"
              >
                {isSubmitting ? 'Verificando acceso...' : 'Entrar al Panel'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
