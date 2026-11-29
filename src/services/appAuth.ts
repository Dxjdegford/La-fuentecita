import { AppUser, UserRole } from '../types/operations';

export interface AuthStatusResponse {
  initialized: boolean;
  envAdminConfigured: boolean;
  hasStoredUsers: boolean;
  googleClientId?: string;
}

// Session Bearer token is kept strictly in JS memory (never in localStorage/sessionStorage).
let sessionToken: string | null = null;
let cachedGoogleClientId: string =
  (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '';

export function getSessionToken(): string | null {
  return sessionToken;
}

export function clearSessionToken(): void {
  sessionToken = null;
}

export function getCachedGoogleClientId(): string {
  return cachedGoogleClientId;
}

async function apiFetch<T>(
  url: string,
  init: RequestInit = {},
  requiresAuth = false
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };

  if (requiresAuth) {
    if (!sessionToken) {
      throw new Error('Sesión no autenticada.');
    }
    headers.Authorization = `Bearer ${sessionToken}`;
  }

  const res = await fetch(url, {
    ...init,
    headers,
  });

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && requiresAuth) {
      sessionToken = null;
    }
    throw new Error(
      body?.error || `Error de comunicación con el servidor (${res.status}).`
    );
  }

  return body as T;
}

export async function getAuthStatus(): Promise<AuthStatusResponse> {
  const status = await apiFetch<AuthStatusResponse>('/api/auth/status');
  if (!cachedGoogleClientId && status.googleClientId) {
    cachedGoogleClientId = status.googleClientId.trim();
  }
  return status;
}

export async function setupInitialAdmin(params: {
  username: string;
  displayName: string;
  password: string;
}): Promise<AppUser> {
  const res = await apiFetch<{ token: string; user: AppUser }>(
    '/api/auth/setup',
    {
      method: 'POST',
      body: JSON.stringify(params),
    }
  );
  sessionToken = res.token;
  return res.user;
}

export async function loginWithPassword(
  username: string,
  password: string
): Promise<AppUser> {
  const res = await apiFetch<{ token: string; user: AppUser }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }
  );
  sessionToken = res.token;
  return res.user;
}

export async function fetchCurrentSessionUser(): Promise<AppUser | null> {
  if (!sessionToken) return null;
  try {
    const res = await apiFetch<{ user: AppUser }>(
      '/api/auth/me',
      { method: 'GET' },
      true
    );
    return res.user;
  } catch {
    sessionToken = null;
    return null;
  }
}

export async function changeMyPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  await apiFetch<{ ok: boolean }>(
    '/api/auth/change-password',
    {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    },
    true
  );
}

export async function fetchManagedUsers(): Promise<AppUser[]> {
  const res = await apiFetch<{ users: AppUser[] }>(
    '/api/users',
    { method: 'GET' },
    true
  );
  return res.users;
}

export async function createManagedUser(params: {
  username: string;
  displayName: string;
  role: UserRole;
  password: string;
}): Promise<AppUser> {
  const res = await apiFetch<{ user: AppUser }>(
    '/api/users',
    {
      method: 'POST',
      body: JSON.stringify(params),
    },
    true
  );
  return res.user;
}

export async function updateManagedUser(
  id: string,
  params: {
    displayName: string;
    role: UserRole;
    active: boolean;
    password?: string;
  }
): Promise<AppUser> {
  const res = await apiFetch<{ user: AppUser }>(
    `/api/users/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(params),
    },
    true
  );
  return res.user;
}

export async function deleteManagedUser(id: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(
    `/api/users/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    true
  );
}
