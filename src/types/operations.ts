export type ActiveSection =
  | 'resumen'
  | 'inventario'
  | 'reportes'
  | 'pagos'
  | 'usuarios';

export type TimeRangeFilter = '7d' | '30d' | 'all';

export type UserRole = 'admin' | 'gerente' | 'operador';

export interface PaymentConfig {
  businessName: string;
  bankName: string;
  accountHolder: string;
  clabe: string;
  accountNumber: string;
  referenceHint: string;
  notes: string;
  whatsappNumber: string;
  transferEnabled: boolean;
  cardEnabled: boolean;
  cashEnabled: boolean;
  qrNfcEnabled: boolean;
  accessToken: string;
  updatedAt: string;
}

export interface PublicPaymentInfo {
  businessName: string;
  bankName: string;
  accountHolder: string;
  clabe: string;
  accountNumber: string;
  referenceHint: string;
  notes: string;
  whatsappNumber: string;
  transferEnabled: boolean;
  cardEnabled: boolean;
  cashEnabled: boolean;
  mesa?: string;
  updatedAt: string;
}

export interface AppUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  isEnvAdmin?: boolean;
}

export interface DailySaleEntry {
  id: string;
  fecha: string; // YYYY-MM-DD
  categoria: string;
  ordenes: number;
  ingresos: number;
  costoInsumos: number;
  canal: string;
  notas: string;
  rowNumber: number;
}

export interface InventoryItem {
  id: string;
  insumo: string;
  categoria: string;
  stockActual: number;
  unidad: string;
  stockMinimo: number;
  costoUnitario: number;
  proveedor: string;
  ultimaActualizacion: string;
  rowNumber: number;
}

export interface RecipeCostItem {
  id: string;
  platillo: string;
  categoria: string;
  porcionesLote: number;
  costoLote: number;
  costoPorcion: number;
  precioVenta: number;
  ingredientesClave: string;
  rowNumber: number;
}

export interface CashClosureItem {
  id: string;
  fecha: string;
  turno: string;
  ventasEfectivo: number;
  ventasTarjeta: number;
  ventasTransferencia: number;
  gastosCaja: number;
  efectivoContado: number;
  diferencia: number;
  responsable: string;
  estado: string;
  rowNumber: number;
}

export interface SheetTabMeta {
  sheetId: number;
  title: string;
}

export interface SheetConnectionInfo {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  tabs: SheetTabMeta[];
  lastSyncedAt: string | null;
}

export interface OperationalDataset {
  sales: DailySaleEntry[];
  inventory: InventoryItem[];
  recipes: RecipeCostItem[];
  closures: CashClosureItem[];
}

export interface PendingWriteConfirmation {
  title: string;
  description: string;
  targetTab: string;
  resourceLabel?: string;
  submittingLabel?: string;
  details: { label: string; value: string }[];
  confirmLabel: string;
  isDestructive?: boolean;
  onConfirm: () => Promise<void>;
}
