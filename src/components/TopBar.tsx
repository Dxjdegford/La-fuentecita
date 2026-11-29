import {
  ExternalLink,
  LogOut,
  Menu,
  RefreshCw,
} from 'lucide-react';
import {
  ActiveSection,
  AppUser,
  SheetConnectionInfo,
  UserRole,
} from '../types/operations';

interface TopBarProps {
  activeSection: ActiveSection;
  appUser: AppUser;
  connection: SheetConnectionInfo | null;
  googleNeedsAuth: boolean;
  isSyncing: boolean;
  onSyncNow: () => void;
  onOpenMobileMenu: () => void;
  onLogout: () => void;
}

const SECTION_TITLES: Record<ActiveSection, string> = {
  resumen: 'Panel Administrativo · Resumen General',
  inventario: 'Panel Administrativo · Inventario y Recetas',
  reportes: 'Panel Administrativo · Reportes y Caja',
  pagos: 'Panel Administrativo · Datos de Pago y QR/NFC',
  usuarios: 'Panel Administrativo · Usuarios y Accesos',
};

const ROLE_NAMES: Record<UserRole, string> = {
  admin: 'Admin',
  gerente: 'Gerente',
  operador: 'Operador',
};

export function TopBar({
  activeSection,
  appUser,
  connection,
  googleNeedsAuth,
  isSyncing,
  onSyncNow,
  onOpenMobileMenu,
  onLogout,
}: TopBarProps) {
  const lastSyncLabel = connection?.lastSyncedAt
    ? new Date(connection.lastSyncedAt).toLocaleTimeString('es-MX', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <header className="sticky top-0 z-30 border-b border-[#e4dec3] bg-[#fbf9f2]/95 px-4 py-3 backdrop-blur-sm sm:px-6 lg:px-8">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#e4dec3] bg-[#fcfbf7] text-[#1b1c18] hover:bg-[#f0eee7] lg:hidden"
            aria-label="Abrir menú de navegación"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#1b1c18]">
              {SECTION_TITLES[activeSection]}
            </p>
            <p className="truncate text-xs text-[#74786f] tabular-nums">
              {appUser.displayName} · {ROLE_NAMES[appUser.role]}
              {lastSyncLabel ? ` · Sincronizado ${lastSyncLabel}` : ''}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {!googleNeedsAuth && connection && (
            <>
              <button
                type="button"
                onClick={onSyncNow}
                disabled={isSyncing}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#4a5d3f] bg-[#fcfbf7] px-3.5 py-2 text-xs font-semibold text-[#334529] transition-colors hover:bg-[#f0eee7] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                />
                <span>{isSyncing ? 'Sincronizando...' : 'Sincronizar'}</span>
              </button>

              <a
                href={connection.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden min-h-[40px] items-center gap-1.5 rounded-lg bg-[#334529] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#27361f] sm:inline-flex whitespace-nowrap shrink-0"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Abrir Sheets</span>
              </a>
            </>
          )}

          <button
            type="button"
            onClick={onLogout}
            title={`Cerrar sesión de @${appUser.username}`}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-[#444840] transition-colors hover:bg-[#f0eee7] hover:text-[#1b1c18] whitespace-nowrap shrink-0"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden md:inline">Cerrar sesión</span>
          </button>
        </div>
      </div>
    </header>
  );
}
