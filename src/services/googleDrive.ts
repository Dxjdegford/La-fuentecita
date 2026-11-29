const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';

export class DriveApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export interface DriveOwnerInfo {
  displayName?: string;
  emailAddress?: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
  size?: string;
  owners?: DriveOwnerInfo[];
  shared?: boolean;
  trashed?: boolean;
}

export interface ListDriveFilesOptions {
  searchQuery?: string;
  spreadsheetsOnly?: boolean;
  foldersOrBackupsOnly?: boolean;
  pageSize?: number;
  pageToken?: string;
}

export const SPREADSHEET_MIME_TYPE = 'application/vnd.google-apps.spreadsheet';
export const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';

function escapeDriveQueryValue(input: string): string {
  return input.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function driveFetch<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.headers || {}),
    },
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    const msg =
      errBody?.error?.message ||
      `Error de Google Drive (${res.status}). Verifica tus permisos e intenta nuevamente.`;
    throw new DriveApiError(msg, res.status);
  }

  return (await res.json()) as T;
}

export async function listDriveFiles(
  accessToken: string,
  options: ListDriveFilesOptions = {}
): Promise<{ files: DriveFileItem[]; nextPageToken?: string }> {
  const {
    searchQuery = '',
    spreadsheetsOnly = false,
    foldersOrBackupsOnly = false,
    pageSize = 30,
    pageToken,
  } = options;

  const queryParts: string[] = ['trashed = false'];

  if (spreadsheetsOnly) {
    queryParts.push(`mimeType = '${SPREADSHEET_MIME_TYPE}'`);
  } else if (foldersOrBackupsOnly) {
    queryParts.push(
      `(mimeType = '${FOLDER_MIME_TYPE}' or mimeType = 'application/json' or mimeType = 'text/csv' or mimeType = 'application/pdf')`
    );
  }

  const trimmedSearch = searchQuery.trim();
  if (trimmedSearch) {
    queryParts.push(`name contains '${escapeDriveQueryValue(trimmedSearch)}'`);
  }

  const params = new URLSearchParams({
    q: queryParts.join(' and '),
    pageSize: String(pageSize),
    orderBy: 'modifiedTime desc',
    fields:
      'nextPageToken,files(id,name,mimeType,modifiedTime,webViewLink,size,owners(displayName,emailAddress),shared,trashed)',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });

  if (pageToken) {
    params.set('pageToken', pageToken);
  }

  const data = await driveFetch<{
    files?: DriveFileItem[];
    nextPageToken?: string;
  }>(`${DRIVE_API_BASE}/files?${params.toString()}`, accessToken);

  return {
    files: data.files || [],
    nextPageToken: data.nextPageToken,
  };
}

export async function uploadBackupToDrive(
  accessToken: string,
  options: {
    fileName: string;
    content: string;
    mimeType?: string;
    description?: string;
  }
): Promise<DriveFileItem> {
  const mimeType = options.mimeType || 'application/json';
  const boundary = `lafuentecita_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const metadata = {
    name: options.fileName.trim(),
    mimeType,
    description:
      options.description ||
      'Respaldo operativo generado desde el panel de La fuentecita.',
  };

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    `Content-Type: ${mimeType}; charset=UTF-8`,
    '',
    options.content,
    `--${boundary}--`,
  ].join('\r\n');

  const params = new URLSearchParams({
    uploadType: 'multipart',
    fields: 'id,name,mimeType,modifiedTime,webViewLink,size',
  });

  return await driveFetch<DriveFileItem>(
    `${DRIVE_UPLOAD_BASE}/files?${params.toString()}`,
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );
}

export async function createDriveFolder(
  accessToken: string,
  folderName: string
): Promise<DriveFileItem> {
  const cleanName = folderName.trim();
  if (!cleanName) {
    throw new Error('Ingresa un nombre válido para la carpeta.');
  }
  const params = new URLSearchParams({
    fields: 'id,name,mimeType,modifiedTime,webViewLink',
  });
  return await driveFetch<DriveFileItem>(
    `${DRIVE_API_BASE}/files?${params.toString()}`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: cleanName,
        mimeType: FOLDER_MIME_TYPE,
      }),
    }
  );
}

export async function renameDriveFile(
  accessToken: string,
  fileId: string,
  newName: string
): Promise<DriveFileItem> {
  const cleanName = newName.trim();
  if (!cleanName) {
    throw new Error('El nombre del archivo no puede estar vacío.');
  }
  const params = new URLSearchParams({
    fields: 'id,name,mimeType,modifiedTime,webViewLink,size',
    supportsAllDrives: 'true',
  });
  return await driveFetch<DriveFileItem>(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?${params.toString()}`,
    accessToken,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: cleanName }),
    }
  );
}

export async function trashDriveFile(
  accessToken: string,
  fileId: string
): Promise<void> {
  const params = new URLSearchParams({
    supportsAllDrives: 'true',
  });
  await driveFetch<DriveFileItem>(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?${params.toString()}`,
    accessToken,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trashed: true }),
    }
  );
}

export function getDriveFileTypeLabel(mimeType: string): string {
  switch (mimeType) {
    case SPREADSHEET_MIME_TYPE:
      return 'Hoja de cálculo de Google';
    case 'application/vnd.google-apps.document':
      return 'Documento de Google';
    case 'application/vnd.google-apps.presentation':
      return 'Presentación de Google';
    case FOLDER_MIME_TYPE:
      return 'Carpeta';
    case 'application/pdf':
      return 'Documento PDF';
    case 'application/json':
      return 'Respaldo JSON';
    case 'text/csv':
      return 'Tabla CSV';
    default:
      if (mimeType.startsWith('image/')) return 'Imagen';
      return 'Archivo';
  }
}

export function formatDriveFileSize(sizeStr?: string): string {
  if (!sizeStr) return '—';
  const bytes = Number(sizeStr);
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
