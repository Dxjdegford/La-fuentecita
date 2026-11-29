import { AlertCircle, FileSpreadsheet, RefreshCw, X } from 'lucide-react';
import { SavedSheetMeta } from '../services/workspaceSheetsConfig';

interface SheetsOptionalBannerProps {
  googleNeedsAuth: boolean;
  isConnectingGoogle: boolean;
  googleError: string | null;
  savedSheetMeta: SavedSheetMeta | null;
  onConnectGoogle: () => void;
  onOpenConnectionModal: () => void;
  onDismiss: () => void;
  onClearGoogleError: () => void;
}

export function SheetsOptionalBanner({
  googleNeedsAuth,
  isConnectingGoogle,
  googleError,
  savedSheetMeta,
  onConnectGoogle,
  onOpenConnectionModal,
  onDismiss,
  onClearGoogleError,
}: SheetsOptionalBannerProps) {
  const hasPreviousSheet = Boolean(savedSheetMeta?.spreadsheetId);

  return (
    <div className="mb-6 rounded-2xl border border-[#e4dec3] bg-[#f6f4ed] px-5 py-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e4dec3] bg-[#fcfbf7] text-[#334529]">
            <FileSpreadsheet className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#1b1c18]">
              {googleNeedsAuth && hasPreviousSheet
                ? `Mostrando datos locales · Hoja guardada: ${savedSheetMeta?.title || 'Google Sheets'}`
                : 'Trabajando con almacenamiento local de la app'}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-[#444840]">
              {googleNeedsAuth && hasPreviousSheet
                ? 'Puedes consultar y capturar movimientos aquí sin iniciar sesión en Google, o autorizar para sincronizar en vivo.'
                : 'Tus ventas, inventario, recetas y cierres se guardan en la app. Vincula Google Sheets cuando desees sincronizarlos.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          {googleNeedsAuth ? (
            <button
              type="button"
              onClick={onConnectGoogle}
              disabled={isConnectingGoogle}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#334529] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#27361f] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isConnectingGoogle ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-3.5 w-3.5" />
              )}
              <span>
                {isConnectingGoogle
                  ? 'Conectando...'
                  : hasPreviousSheet
                  ? 'Autorizar y sincronizar'
                  : 'Vincular Google Sheets'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenConnectionModal}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#334529] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#27361f] whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Vincular Google Sheets</span>
            </button>
          )}

          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-[#444840] transition-colors hover:bg-[#eae8e1] hover:text-[#1b1c18] whitespace-nowrap shrink-0"
            aria-label="Ocultar aviso"
          >
            <X className="h-3.5 w-3.5" />
            <span>Ocultar</span>
          </button>
        </div>
      </div>

      {googleError && (
        <div className="mt-3 flex items-start justify-between gap-3 rounded-xl border border-[#a83b2e]/30 bg-[#ffdad6]/55 px-4 py-2.5 text-xs text-[#93000a]">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{googleError}</span>
          </div>
          <button
            type="button"
            onClick={onClearGoogleError}
            className="font-semibold underline shrink-0"
          >
            Cerrar
          </button>
        </div>
      )}
    </div>
  );
}
