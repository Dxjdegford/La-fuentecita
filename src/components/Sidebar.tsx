import {
  BarChart3,
  ExternalLink,
  FileSpreadsheet,
  Package,
  QrCode,
  Receipt,
  Settings2,
  Users,
  X,
} from 'lucide-react';
import {
  ActiveSection,
  SheetConnectionInfo,
  UserRole,
} from '../types/operations';
import { BrandLogo } from './BrandLogo';

interface SidebarProps {
  activeSection: ActiveSection;
  onSelectSection: (section: ActiveSection) => void;
  userRole: UserRole;
  connection: SheetConnectionInfo | null;
  googleNeedsAuth: boolean;
  onConnectGoogle: () => void;
  onOpenConnectionModal: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  userRole,
  connection,
  googleNeedsAuth,
  onConnectGoogle,
  onOpenConnectionModal,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navItems: {
    id: ActiveSection;
    label: string;
    subtitle: string;
    icon: typeof BarChart3;
  }[] = [
    {
      id: 'resumen',
      label: 'Resumen General',
      subtitle: 'KPIs y gráficas',
      icon: BarChart3,
    },
    {
      id: 'inventario',
      label: 'Inventario y Recetas',
      subtitle: 'Insumos y costos',
      icon: Package,
    },
    {
      id: 'reportes',
      label: 'Reportes y Caja',
      subtitle: 'Arqueo por turno',
      icon: Receipt,
    },
    {
      id: 'pagos',
      label: 'Datos de Pago',
      subtitle: 'Transferencia, QR y NFC',
      icon: QrCode,
    },
    {
      id: 'usuarios',
      label: userRole === 'admin' ? 'Usuarios y Accesos' : 'Mi Cuenta',
      subtitle:
        userRole === 'admin' ? 'Cuentas y roles' : 'Perfil y contraseña',
      icon: Users,
    },
  ];

  const sidebarBody = (
    <div className="flex h-full flex-col justify-between bg-[#f6f4ed] px-5 py-6">
      <div>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandLogo size={44} />
            <div>
              <p className="font-heritage text-lg font-semibold leading-tight text-[#1b1c18]">
                La fuentecita
              </p>
              <p className="text-xs text-[#444840]">Cocina Tradicional · 1981</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#444840] hover:bg-[#eae8e1] lg:hidden"
            aria-label="Cerrar menú"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="mt-8 space-y-1.5" aria-label="Navegación principal">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectSection(item.id);
                  onCloseMobile();
                }}
                className={`flex min-h-[48px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                  active
                    ? 'bg-[#334529] text-white'
                    : 'text-[#1b1c18] hover:bg-[#eae8e1]'
                }`}
              >
                <Icon
                  className={`h-5 w-5 shrink-0 ${
                    active ? 'text-[#d3e9c3]' : 'text-[#4a5d3f]'
                  }`}
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">
                    {item.label}
                  </div>
                  <div
                    className={`truncate text-xs ${
                      active ? 'text-[#d3e9c3]' : 'text-[#74786f]'
                    }`}
                  >
                    {item.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Tarjeta de Google Sheets */}
      <div className="mt-8 rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#334529]">
          <FileSpreadsheet className="h-4 w-4 shrink-0" />
          <span>Google Sheets en Vivo</span>
        </div>

        {googleNeedsAuth ? (
          <div className="mt-2.5">
            <p className="text-xs text-[#444840]">
              Autoriza Google para vincular tu hoja y acceder a Drive.
            </p>
            <button
              type="button"
              onClick={() => {
                onConnectGoogle();
                onCloseMobile();
              }}
              className="mt-3 w-full min-h-[38px] rounded-lg bg-[#334529] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#27361f]"
            >
              Autorizar Sheets y Drive
            </button>
          </div>
        ) : connection ? (
          <div className="mt-2.5 space-y-3">
            <div>
              <p className="truncate text-sm font-semibold text-[#1b1c18]">
                {connection.title}
              </p>
              <p className="mt-0.5 text-xs text-[#444840]">
                Editable desde cualquier celular
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <a
                href={connection.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#f0eee7] px-3 py-1.5 text-xs font-semibold text-[#1b1c18] transition-colors hover:bg-[#e4e2dc]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Abrir Hoja en Sheets
              </a>
              <button
                type="button"
                onClick={() => {
                  onOpenConnectionModal();
                  onCloseMobile();
                }}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#d8d1c0] px-3 py-1.5 text-xs font-semibold text-[#444840] transition-colors hover:bg-[#f0eee7] hover:text-[#1b1c18]"
              >
                <Settings2 className="h-3.5 w-3.5" />
                Cambiar o crear hoja
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-2.5">
            <p className="text-xs text-[#444840]">
              Sin hoja vinculada todavía.
            </p>
            <button
              type="button"
              onClick={() => {
                onOpenConnectionModal();
                onCloseMobile();
              }}
              className="mt-3 w-full min-h-[38px] rounded-lg bg-[#334529] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#27361f]"
            >
              Vincular hoja
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-[280px] shrink-0 border-r border-[#e4dec3] lg:block">
        <div className="sticky top-0 h-screen overflow-y-auto">
          {sidebarBody}
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#1b1c18]/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[280px] max-w-[85vw] border-r border-[#e4dec3] bg-[#f6f4ed]">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}
