import { getAuthStatus, getCachedGoogleClientId } from './appAuth';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.activity',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.apps.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.install',
  'https://www.googleapis.com/auth/drive.meet.readonly',
  'https://www.googleapis.com/auth/drive.metadata',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.scripts',
];

export const SHEETS_SCOPES = WORKSPACE_SCOPES;

interface TokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface TokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    hint?: string;
    callback: (response: TokenResponse) => void;
    error_callback?: (error: { type?: string; message?: string }) => void;
  }) => TokenClient;
  revoke?: (token: string, done?: () => void) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

// Google Workspace (Sheets + Drive) OAuth access token is kept strictly in JS memory.
let cachedAccessToken: string | null = null;

async function ensureGisLoaded(timeoutMs = 6000): Promise<GoogleAccountsOAuth2> {
  if (window.google?.accounts?.oauth2) {
    return window.google.accounts.oauth2;
  }

  // Inject script tag dynamically if missing or still loading
  const existing = document.querySelector(
    'script[src^="https://accounts.google.com/gsi/client"]'
  );
  if (!existing) {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
  }

  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (window.google?.accounts?.oauth2) {
      return window.google.accounts.oauth2;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  throw new Error(
    'No se pudo cargar el servicio de inicio de sesión de Google. Verifica tu conexión e intenta de nuevo.'
  );
}

async function resolveOAuthClientId(): Promise<string> {
  const cached = getCachedGoogleClientId();
  if (cached) return cached;

  const status = await getAuthStatus();
  if (status.googleClientId) {
    return status.googleClientId;
  }

  throw new Error(
    'No hay un Client ID de Google OAuth configurado para autorizar Sheets y Drive.'
  );
}

// Explicit Google Workspace (Sheets + Drive) OAuth Authorization via Google Identity Services
export const googleSignIn = async (
  loginHintEmail?: string
): Promise<{
  accessToken: string;
}> => {
  const [oauth2, clientId] = await Promise.all([
    ensureGisLoaded(),
    resolveOAuthClientId(),
  ]);

  return await new Promise<{ accessToken: string }>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: WORKSPACE_SCOPES.join(' '),
      hint: loginHintEmail,
      callback: (response: TokenResponse) => {
        if (response.error || !response.access_token) {
          reject(
            new Error(
              response.error_description ||
                'No se obtuvo el permiso de Google Sheets y Google Drive. Intenta autorizar nuevamente.'
            )
          );
          return;
        }
        cachedAccessToken = response.access_token;
        resolve({ accessToken: cachedAccessToken });
      },
      error_callback: (err) => {
        reject(
          new Error(
            err?.message ||
              'Se canceló o cerró la ventana de autorización de Google.'
          )
        );
      },
    });

    client.requestAccessToken({ prompt: cachedAccessToken ? '' : 'consent' });
  });
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const clearAccessToken = (): void => {
  cachedAccessToken = null;
};

export const revokeGoogleToken = (): void => {
  const token = cachedAccessToken;
  cachedAccessToken = null;
  if (token && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(token);
    } catch {
      // Ignore revoke errors on logout
    }
  }
};
