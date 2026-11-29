import { getSessionToken } from './appAuth';

export interface SavedSheetMeta {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
}

export async function loadSavedSheetConnectionFromServer(): Promise<SavedSheetMeta | null> {
  const token = getSessionToken();
  if (!token) return null;
  try {
    const res = await fetch('/api/sheet-connection', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const body = await res.json().catch(() => null);
    const conn = body?.connection;
    if (typeof conn?.spreadsheetId === 'string' && conn.spreadsheetId) {
      return {
        spreadsheetId: conn.spreadsheetId,
        spreadsheetUrl: String(conn.spreadsheetUrl || ''),
        title: String(conn.title || ''),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function loadSavedSheetIdFromServer(): Promise<string | null> {
  const saved = await loadSavedSheetConnectionFromServer();
  return saved?.spreadsheetId ?? null;
}

export async function saveSheetConnectionToServer(params: {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
}): Promise<void> {
  const token = getSessionToken();
  if (!token) return;
  try {
    await fetch('/api/sheet-connection', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });
  } catch {
    // Non-fatal fallback; localStorage keeps local browser preference
  }
}
