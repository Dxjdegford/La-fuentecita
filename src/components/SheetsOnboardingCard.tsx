import { FileSpreadsheet, Link2, Smartphone } from 'lucide-react';

interface SheetsOnboardingCardProps {
  googleNeedsAuth: boolean;
  isConnectingGoogle: boolean;
  googleError: string | null;
  onConnectGoogle: () => void;
  onOpenConnectionModal: () => void;
}

export function SheetsOnboardingCard({
  googleNeedsAuth,
  isConnectingGoogle,
  googleError,
  onConnectGoogle,
  onOpenConnectionModal,
}: SheetsOnboardingCardProps) {
  return (
    <div className="mx-auto mt-6 max-w-2xl rounded-3xl border border-[#e4dec3] bg-[#fcfbf7] p-8 elevation-card sm:p-10">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#f0eee7] text-[#334529]">
          <FileSpreadsheet className="h-6 w-6" />
        </div>
        <div>
          <h1 className="font-heritage text-2xl font-semibold text-[#1b1c18] sm:text-3xl">
            Vincula tu Hoja de Cálculo de Google
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#444840]">
            Ya iniciaste sesión en el panel. Ahora autoriza tu cuenta de Google para crear o vincular una hoja de cálculo donde se guardarán tus gráficas, inventario, recetas y cierres de caja con acceso desde cualquier celular.
          </p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 border-y border-[#e4dec3] py-5 sm:grid-cols-2">
          <div className="flex items-start gap-3">
          <Link2 className="mt-0.5 h-5 w-5 shrink-0 text-[#334529]" />
          <div>
            <p className="text-sm font-semibold text-[#1b1c18]">
              1. Autoriza Google Sheets y Drive
            </p>
            <p className="mt-0.5 text-xs text-[#444840]">
              Permite elegir archivos desde tu Google Drive, crear respaldos y sincronizar hojas de cálculo.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-[#d97736]" />
          <div>
            <p className="text-sm font-semibold text-[#1b1c18]">
              2. Crea o Vincula tu Hoja
            </p>
            <p className="mt-0.5 text-xs text-[#444840]">
              Genera la plantilla limpia, selecciónala desde Drive o pega su enlace.
            </p>
          </div>
        </div>
      </div>

      {googleError && (
        <div className="mt-5 rounded-xl border border-[#a83b2e]/30 bg-[#ffdad6]/60 px-4 py-3 text-sm text-[#93000a]">
          {googleError}
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-4">
        {googleNeedsAuth ? (
          <button
            type="button"
            onClick={onConnectGoogle}
            disabled={isConnectingGoogle}
            className="gsi-material-button"
          >
            <div className="gsi-material-button-state" />
            <div className="gsi-material-button-content-wrapper">
              <div className="gsi-material-button-icon">
                <svg
                  version="1.1"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 48 48"
                  style={{ display: 'block' }}
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                  <path fill="none" d="M0 0h48v48H0z" />
                </svg>
              </div>
              <span className="gsi-material-button-contents">
                {isConnectingGoogle
                  ? 'Autorizando Sheets y Drive...'
                  : 'Sign in with Google'}
              </span>
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenConnectionModal}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#334529] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#27361f]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Crear o Vincular Hoja de Cálculo
          </button>
        )}
      </div>
    </div>
  );
}
