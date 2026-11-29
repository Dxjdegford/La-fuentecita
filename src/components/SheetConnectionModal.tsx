import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  FolderSearch,
  Link2,
  RefreshCw,
  Smartphone,
  X,
} from 'lucide-react';
import { SheetConnectionInfo } from '../types/operations';
import { extractSpreadsheetId } from '../services/googleSheets';
import { getAccessToken } from '../services/googleAuth';
import {
  DriveApiError,
  DriveFileItem,
  listDriveFiles,
} from '../services/googleDrive';

interface SheetConnectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentConnection: SheetConnectionInfo | null;
  onCreateTemplate: (title: string) => Promise<void>;
  onLinkExisting: (spreadsheetId: string) => Promise<void>;
  onTokenExpired?: () => void;
  isWorking: boolean;
  errorMessage: string | null;
}

export function SheetConnectionModal({
  isOpen,
  onClose,
  currentConnection,
  onCreateTemplate,
  onLinkExisting,
  onTokenExpired,
  isWorking,
  errorMessage,
}: SheetConnectionModalProps) {
  const [mode, setMode] = useState<'create' | 'link'>('create');
  const [templateTitle, setTemplateTitle] = useState(
    'La fuentecita — Gestión Operativa'
  );
  const [sheetUrlOrId, setSheetUrlOrId] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [driveSheets, setDriveSheets] = useState<DriveFileItem[]>([]);
  const [driveSearch, setDriveSearch] = useState('');
  const [loadingDrive, setLoadingDrive] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);

  const loadDriveSpreadsheets = useCallback(
    async (query = '') => {
      const token = getAccessToken();
      if (!token) return;
      setLoadingDrive(true);
      setDriveError(null);
      try {
        const res = await listDriveFiles(token, {
          spreadsheetsOnly: true,
          searchQuery: query,
          pageSize: 12,
        });
        setDriveSheets(res.files);
      } catch (err) {
        if (err instanceof DriveApiError && err.status === 401) {
          onTokenExpired?.();
          return;
        }
        setDriveError(
          err instanceof Error
            ? err.message
            : 'No se pudo consultar Google Drive.'
        );
      } finally {
        setLoadingDrive(false);
      }
    },
    [onTokenExpired]
  );

  useEffect(() => {
    if (isOpen && mode === 'link') {
      void loadDriveSpreadsheets('');
    }
  }, [isOpen, mode, loadDriveSpreadsheets]);

  if (!isOpen) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    await onCreateTemplate(templateTitle);
  };

  const handleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const id = extractSpreadsheetId(sheetUrlOrId);
    if (!id) {
      setLocalError(
        'Ingresa un enlace completo de Google Sheets o un ID válido de hoja de cálculo.'
      );
      return;
    }
    await onLinkExisting(id);
  };

  const handleCopyUrl = async () => {
    if (!currentConnection?.spreadsheetUrl) return;
    try {
      await navigator.clipboard.writeText(currentConnection.spreadsheetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1b1c18]/45 px-4 py-6 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-connection-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#e4dec3] bg-[#fcfbf7] p-6 elevation-dialog">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="sheet-connection-modal-title"
              className="font-heritage text-2xl font-semibold text-[#1b1c18]"
            >
              Conexión con Google Sheets y Drive
            </h2>
            <p className="mt-1 text-sm text-[#444840]">
              Elige una hoja desde tu Google Drive, pega un enlace existente o genera una plantilla limpia para operar desde cualquier celular.
            </p>
          </div>
          {currentConnection && (
            <button
              type="button"
              onClick={onClose}
              disabled={isWorking}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#444840] transition-colors hover:bg-[#f0eee7] hover:text-[#1b1c18]"
              aria-label="Cerrar ventana"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {currentConnection && (
          <div className="mt-5 rounded-2xl border border-[#e4dec3] bg-[#f6f4ed] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold tracking-wider text-[#444840] uppercase">
                  Hoja conectada actualmente
                </p>
                <p className="mt-1 truncate font-heritage text-lg font-semibold text-[#1b1c18]">
                  {currentConnection.title}
                </p>
                <p className="mt-0.5 text-xs text-[#444840]">
                  {currentConnection.tabs.length} pestañas detectadas · Acceso móvil directo
                </p>
              </div>
              <Smartphone className="h-5 w-5 shrink-0 text-[#334529]" />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <a
                href={currentConnection.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#334529] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#27361f] whitespace-nowrap shrink-0"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Abrir en Google Sheets
              </a>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#c4c8bd] bg-[#fcfbf7] px-4 py-2 text-xs font-semibold text-[#1b1c18] transition-colors hover:bg-[#f0eee7] whitespace-nowrap shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#476c46]" />
                    Enlace copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copiar enlace para celular
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        <div className="mt-6 flex items-center gap-1 rounded-xl bg-[#f0eee7] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setLocalError(null);
            }}
            className={`flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
              mode === 'create'
                ? 'bg-[#fcfbf7] text-[#1b1c18] shadow-sm'
                : 'text-[#444840] hover:text-[#1b1c18]'
            }`}
          >
            <FilePlus2 className="h-4 w-4" />
            Crear plantilla nueva
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('link');
              setLocalError(null);
            }}
            className={`flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
              mode === 'link'
                ? 'bg-[#fcfbf7] text-[#1b1c18] shadow-sm'
                : 'text-[#444840] hover:text-[#1b1c18]'
            }`}
          >
            <Link2 className="h-4 w-4" />
            Elegir desde Drive o URL
          </button>
        </div>

        {(localError || errorMessage) && (
          <div className="mt-4 rounded-xl border border-[#a83b2e]/30 bg-[#ffdad6]/60 px-4 py-3 text-sm text-[#93000a]">
            {localError || errorMessage}
          </div>
        )}

        {mode === 'create' ? (
          <form onSubmit={handleCreate} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="template-title-input"
                className="block text-sm font-semibold text-[#1b1c18]"
              >
                Nombre de la nueva hoja de cálculo
              </label>
              <input
                id="template-title-input"
                type="text"
                value={templateTitle}
                onChange={(e) => setTemplateTitle(e.target.value)}
                required
                className="mt-1.5 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-4 py-3 text-sm text-[#1b1c18] outline-none transition-shadow focus:border-[#334529] focus:ring-2 focus:ring-[#334529]/15"
                placeholder="Ej. La fuentecita — Gestión Operativa"
              />
              <p className="mt-2 text-xs text-[#444840]">
                Se crearán 4 pestañas limpias en español (Ventas_Diarias, Inventario, Recetas_Costos y Cierre_Caja), únicamente con sus encabezados, listas para empezar a capturar tus datos reales desde aquí o desde Google Sheets en tu celular.
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              {currentConnection && (
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isWorking}
                  className="min-h-[44px] rounded-lg border border-[#4a5d3f] px-5 py-2.5 text-sm font-semibold text-[#334529] hover:bg-[#334529]/8"
                >
                  Cancelar
                </button>
              )}
              <button
                type="submit"
                disabled={isWorking}
                className="min-h-[44px] rounded-lg bg-[#334529] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#27361f] disabled:opacity-60"
              >
                {isWorking
                  ? 'Creando hoja en Google Drive...'
                  : 'Crear plantilla en Google Sheets'}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-5 space-y-5">
            {/* Selector directo desde Google Drive */}
            <div className="rounded-2xl border border-[#e4dec3] bg-[#f6f4ed] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#334529]">
                  <FolderSearch className="h-4 w-4" />
                  <span>Tus hojas de cálculo en Google Drive</span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadDriveSpreadsheets(driveSearch)}
                  disabled={loadingDrive}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#334529] hover:underline disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${loadingDrive ? 'animate-spin' : ''}`}
                  />
                  Actualizar
                </button>
              </div>

              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={driveSearch}
                  onChange={(e) => setDriveSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void loadDriveSpreadsheets(driveSearch);
                    }
                  }}
                  placeholder="Filtrar hojas en Drive..."
                  className="min-h-[40px] flex-1 rounded-lg border border-[#d8d1c0] bg-[#fcfbf7] px-3 py-1.5 text-xs text-[#1b1c18] outline-none focus:border-[#334529]"
                />
                <button
                  type="button"
                  onClick={() => void loadDriveSpreadsheets(driveSearch)}
                  className="min-h-[40px] rounded-lg border border-[#4a5d3f] bg-[#fcfbf7] px-3 py-1.5 text-xs font-semibold text-[#334529] hover:bg-[#f0eee7]"
                >
                  Buscar
                </button>
              </div>

              {driveError && (
                <p className="mt-2 text-xs text-[#93000a]">{driveError}</p>
              )}

              <div className="mt-3 max-h-48 divide-y divide-[#e4dec3] overflow-y-auto rounded-xl border border-[#e4dec3] bg-[#fcfbf7]">
                {loadingDrive ? (
                  <p className="px-3 py-4 text-center text-xs text-[#444840]">
                    Buscando hojas en tu Google Drive...
                  </p>
                ) : driveSheets.length === 0 ? (
                  <p className="px-3 py-4 text-center text-xs text-[#444840]">
                    No se encontraron hojas de cálculo recientes en tu Drive.
                  </p>
                ) : (
                  driveSheets.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#334529]" />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[#1b1c18]">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-[#74786f]">
                            {item.modifiedTime
                              ? `Editada ${new Date(item.modifiedTime).toLocaleDateString('es-MX')}`
                              : 'Google Sheets'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isWorking}
                        onClick={() => void onLinkExisting(item.id)}
                        className="min-h-[36px] shrink-0 rounded-lg bg-[#334529] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#27361f] disabled:opacity-50"
                      >
                        Seleccionar
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <form onSubmit={handleLink} className="space-y-4">
              <div>
                <label
                  htmlFor="existing-sheet-input"
                  className="block text-sm font-semibold text-[#1b1c18]"
                >
                  O pega la URL / ID de tu hoja de cálculo
                </label>
                <input
                  id="existing-sheet-input"
                  type="text"
                  value={sheetUrlOrId}
                  onChange={(e) => setSheetUrlOrId(e.target.value)}
                  required
                  className="mt-1.5 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-4 py-3 text-sm text-[#1b1c18] outline-none transition-shadow focus:border-[#334529] focus:ring-2 focus:ring-[#334529]/15"
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                />
                <p className="mt-2 text-xs text-[#444840]">
                  Si tu hoja aún no tiene alguna de las pestañas operativas, podrás confirmar su creación automática sin sobrescribir tus pestañas actuales.
                </p>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                {currentConnection && (
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={isWorking}
                    className="min-h-[44px] rounded-lg border border-[#4a5d3f] px-5 py-2.5 text-sm font-semibold text-[#334529] hover:bg-[#334529]/8"
                  >
                    Cancelar
                  </button>
                )}
                <button
                  type="submit"
                  disabled={isWorking}
                  className="min-h-[44px] rounded-lg bg-[#334529] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#27361f] disabled:opacity-60"
                >
                  {isWorking ? 'Conectando...' : 'Conectar hoja por enlace'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
