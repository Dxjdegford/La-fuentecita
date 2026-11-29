import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  revokeGoogleToken,
} from './services/googleAuth';
import {
  clearSessionToken,
  fetchCurrentSessionUser,
  getAuthStatus,
} from './services/appAuth';
import {
  loadSavedSheetConnectionFromServer,
  loadSavedSheetIdFromServer,
  SavedSheetMeta,
  saveSheetConnectionToServer,
} from './services/workspaceSheetsConfig';
import {
  addLocalClosure,
  addLocalInventory,
  addLocalRecipe,
  addLocalSale,
  clearLocalOperationalData,
  deleteLocalClosure,
  deleteLocalInventory,
  deleteLocalRecipe,
  deleteLocalSale,
  fetchLocalOperationalData,
  updateLocalClosure,
  updateLocalInventory,
  updateLocalRecipe,
  updateLocalSale,
} from './services/localOperations';
import {
  appendSheetRow,
  appendSheetRowsBatch,
  createTemplateSpreadsheet,
  deleteSheetRow,
  ensureMissingTabs,
  fetchAllOperationalData,
  getSpreadsheetMetadata,
  SheetsApiError,
  TAB_NAMES,
  updateSheetRow,
} from './services/googleSheets';
import {
  ActiveSection,
  AppUser,
  CashClosureItem,
  DailySaleEntry,
  InventoryItem,
  OperationalDataset,
  PendingWriteConfirmation,
  RecipeCostItem,
  SheetConnectionInfo,
} from './types/operations';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { SheetsOptionalBanner } from './components/SheetsOptionalBanner';
import { SheetConnectionModal } from './components/SheetConnectionModal';
import { ConfirmMutationModal } from './components/ConfirmMutationModal';
import { OverviewView } from './components/OverviewView';
import { InventoryRecipesView } from './components/InventoryRecipesView';
import { CashReportsView } from './components/CashReportsView';
import { UsersManagementView } from './components/UsersManagementView';
import { PaymentSettingsView } from './components/PaymentSettingsView';
import { CustomerPaymentView } from './components/CustomerPaymentView';

const SAVED_SHEET_KEY = 'heritage_hearth_spreadsheet_id';

const EMPTY_DATASET: OperationalDataset = {
  sales: [],
  inventory: [],
  recipes: [],
  closures: [],
};

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const clienteToken = params.get('pago_cliente');
  const vistaParam = params.get('vista');

  if (clienteToken !== null || vistaParam === 'cliente') {
    return (
      <ErrorBoundary>
        <CustomerPaymentView
          token={clienteToken ?? ''}
          mesa={params.get('mesa') ?? undefined}
          via={params.get('via') ?? undefined}
        />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <BackOfficeApp />
    </ErrorBoundary>
  );
}

function BackOfficeApp() {
  // Step 1: Express Session Auth state
  const [appUser, setAppUser] = useState<AppUser | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);

  // Step 2: Optional Google Sheets OAuth state
  const [googleNeedsAuth, setGoogleNeedsAuth] = useState<boolean>(true);
  const [isConnectingGoogle, setIsConnectingGoogle] = useState<boolean>(false);
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null);
  const [savedSheetMeta, setSavedSheetMeta] = useState<SavedSheetMeta | null>(
    null
  );
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(false);

  const [activeSection, setActiveSection] = useState<ActiveSection>('resumen');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const [connection, setConnection] = useState<SheetConnectionInfo | null>(null);
  const [dataset, setDataset] = useState<OperationalDataset>(EMPTY_DATASET);
  const [isLoadingLocal, setIsLoadingLocal] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [connectionModalOpen, setConnectionModalOpen] = useState<boolean>(false);
  const [connectionModalError, setConnectionModalError] = useState<string | null>(
    null
  );
  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingWriteConfirmation | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isSheetsLive = Boolean(!googleNeedsAuth && connection);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const loadLocalOperationalState = useCallback(async () => {
    setIsLoadingLocal(true);
    try {
      const localData = await fetchLocalOperationalData();
      setDataset(localData);
    } catch (err) {
      setSyncError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los datos operativos de la app.'
      );
    } finally {
      setIsLoadingLocal(false);
    }
  }, []);

  const loadSpreadsheet = useCallback(
    async (
      token: string,
      spreadsheetId: string,
      promptMissingTabs = true,
      checkLocalSync = promptMissingTabs
    ) => {
      setIsSyncing(true);
      setSyncError(null);
      setConnectionModalError(null);
      try {
        const meta = await getSpreadsheetMetadata(token, spreadsheetId);
        const tabTitles = meta.tabs.map((t) => t.title);
        const missingTabs = Object.values(TAB_NAMES).filter(
          (req) => !tabTitles.includes(req)
        );

        localStorage.setItem(SAVED_SHEET_KEY, meta.spreadsheetId);
        void saveSheetConnectionToServer({
          spreadsheetId: meta.spreadsheetId,
          spreadsheetUrl: meta.spreadsheetUrl,
          title: meta.title,
        });
        setSavedSheetMeta({
          spreadsheetId: meta.spreadsheetId,
          spreadsheetUrl: meta.spreadsheetUrl,
          title: meta.title,
        });
        setConnection(meta);

        const data = await fetchAllOperationalData(
          token,
          meta.spreadsheetId,
          tabTitles
        );
        setDataset(data);
        setConnectionModalOpen(false);

        const offerLocalMigrationIfPresent = async () => {
          const localData = await fetchLocalOperationalData().catch(() => null);
          if (!localData) return;
          const totalLocal =
            localData.sales.length +
            localData.inventory.length +
            localData.recipes.length +
            localData.closures.length;

          if (totalLocal === 0) return;

          const details: { label: string; value: string }[] = [];
          if (localData.sales.length > 0) {
            details.push({
              label: 'Ventas locales',
              value: `${localData.sales.length} registros`,
            });
          }
          if (localData.inventory.length > 0) {
            details.push({
              label: 'Insumos de inventario',
              value: `${localData.inventory.length} registros`,
            });
          }
          if (localData.recipes.length > 0) {
            details.push({
              label: 'Recetas y costos',
              value: `${localData.recipes.length} registros`,
            });
          }
          if (localData.closures.length > 0) {
            details.push({
              label: 'Cierres de caja',
              value: `${localData.closures.length} registros`,
            });
          }
          details.push({
            label: 'Total por sincronizar',
            value: `${totalLocal} registros`,
          });

          setPendingConfirmation({
            title: 'Sincronizar registros guardados en la app',
            description:
              'Tienes movimientos guardados localmente en la app. ¿Deseas subirlos ahora a tu hoja de Google Sheets? Si cancelas, abrirás la hoja tal como está sin borrar tus datos locales.',
            targetTab: 'Todas las pestañas operativas',
            resourceLabel: `Hoja: ${meta.title}`,
            submittingLabel: 'Subiendo registros a Google Sheets...',
            confirmLabel: 'Subir a Google Sheets',
            details,
            onConfirm: async () => {
              const activeToken = getAccessToken();
              if (!activeToken) {
                setPendingConfirmation(null);
                setConnection(null);
                setGoogleNeedsAuth(true);
                return;
              }

              await appendSheetRowsBatch(
                activeToken,
                meta.spreadsheetId,
                TAB_NAMES.SALES,
                localData.sales.map((entry) => [
                  entry.id,
                  entry.fecha,
                  entry.categoria,
                  entry.ordenes,
                  entry.ingresos,
                  entry.costoInsumos,
                  entry.canal,
                  entry.notas,
                ])
              );
              await appendSheetRowsBatch(
                activeToken,
                meta.spreadsheetId,
                TAB_NAMES.INVENTORY,
                localData.inventory.map((item) => [
                  item.id,
                  item.insumo,
                  item.categoria,
                  item.stockActual,
                  item.unidad,
                  item.stockMinimo,
                  item.costoUnitario,
                  item.proveedor,
                  item.ultimaActualizacion,
                ])
              );
              await appendSheetRowsBatch(
                activeToken,
                meta.spreadsheetId,
                TAB_NAMES.RECIPES,
                localData.recipes.map((rec) => [
                  rec.id,
                  rec.platillo,
                  rec.categoria,
                  rec.porcionesLote,
                  rec.costoLote,
                  rec.costoPorcion,
                  rec.precioVenta,
                  rec.ingredientesClave,
                ])
              );
              await appendSheetRowsBatch(
                activeToken,
                meta.spreadsheetId,
                TAB_NAMES.CASH,
                localData.closures.map((c) => [
                  c.id,
                  c.fecha,
                  c.turno,
                  c.ventasEfectivo,
                  c.ventasTarjeta,
                  c.ventasTransferencia,
                  c.gastosCaja,
                  c.efectivoContado,
                  c.diferencia,
                  c.responsable,
                  c.estado,
                ])
              );

              await clearLocalOperationalData();
              setPendingConfirmation(null);
              await loadSpreadsheet(activeToken, meta.spreadsheetId, false, false);
              showToast('Registros locales sincronizados con Google Sheets.');
            },
          });
        };

        if (promptMissingTabs && missingTabs.length > 0) {
          setPendingConfirmation({
            title: 'Agregar pestañas operativas faltantes',
            description:
              'La hoja vinculada no contiene todas las pestañas esperadas. ¿Deseas crear automáticamente las pestañas faltantes con sus encabezados en español?',
            targetTab: missingTabs.join(', '),
            resourceLabel: `Hoja: ${meta.title}`,
            confirmLabel: 'Crear pestañas faltantes',
            details: [
              { label: 'Hoja seleccionada', value: meta.title },
              { label: 'Pestañas por agregar', value: missingTabs.join(', ') },
            ],
            onConfirm: async () => {
              const activeToken = getAccessToken();
              if (!activeToken) {
                setPendingConfirmation(null);
                setConnection(null);
                setGoogleNeedsAuth(true);
                return;
              }
              await ensureMissingTabs(
                activeToken,
                meta.spreadsheetId,
                missingTabs
              );
              setPendingConfirmation(null);
              await loadSpreadsheet(activeToken, meta.spreadsheetId, false, true);
              showToast('Pestañas operativas agregadas correctamente.');
            },
          });
        } else if (checkLocalSync) {
          await offerLocalMigrationIfPresent();
        }
      } catch (err) {
        if (err instanceof SheetsApiError && err.status === 401) {
          clearAccessToken();
          setConnection(null);
          setGoogleNeedsAuth(true);
          setGoogleAuthError(
            'Tu autorización de Google Sheets expiró. Sigues operando en modo local; vuelve a conectar Google para sincronizar.'
          );
          await loadLocalOperationalState();
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'No se pudo leer la hoja de cálculo seleccionada.';
        setSyncError(message);
        setConnectionModalError(message);
      } finally {
        setIsSyncing(false);
      }
    },
    [loadLocalOperationalState, showToast]
  );

  // Initialize auth status & in-memory session check on mount
  useEffect(() => {
    let active = true;
    Promise.all([getAuthStatus().catch(() => null), fetchCurrentSessionUser()])
      .then(([, sessionUser]) => {
        if (!active) return;
        setAppUser(sessionUser);
      })
      .finally(() => {
        if (active) setIsCheckingSession(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Load local app operational data & saved sheet metadata immediately after login
  useEffect(() => {
    if (!appUser) return;
    void loadLocalOperationalState();
    void loadSavedSheetConnectionFromServer().then((saved) => {
      if (saved) setSavedSheetMeta(saved);
    });
  }, [appUser, loadLocalOperationalState]);

  const handleConnectGoogle = async () => {
    setIsConnectingGoogle(true);
    setGoogleAuthError(null);
    try {
      const result = await googleSignIn();
      setGoogleNeedsAuth(false);
      const remoteId = await loadSavedSheetIdFromServer();
      const savedId = remoteId || localStorage.getItem(SAVED_SHEET_KEY);
      if (savedId) {
        await loadSpreadsheet(result.accessToken, savedId, true, true);
      } else {
        setConnectionModalOpen(true);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo completar la autorización con Google Sheets y Drive.';
      setGoogleAuthError(msg);
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  const handleLogout = () => {
    clearSessionToken();
    revokeGoogleToken();
    setAppUser(null);
    setAuthError(null);
    setGoogleNeedsAuth(true);
    setGoogleAuthError(null);
    setConnection(null);
    setSavedSheetMeta(null);
    setBannerDismissed(false);
    setDataset(EMPTY_DATASET);
    setActiveSection('resumen');
  };

  const handleCreateTemplate = async (title: string) => {
    const token = getAccessToken();
    if (!token) {
      setGoogleNeedsAuth(true);
      return;
    }
    setIsSyncing(true);
    setConnectionModalError(null);
    try {
      const createdMeta = await createTemplateSpreadsheet(token, title);
      localStorage.setItem(SAVED_SHEET_KEY, createdMeta.spreadsheetId);
      void saveSheetConnectionToServer({
        spreadsheetId: createdMeta.spreadsheetId,
        spreadsheetUrl: createdMeta.spreadsheetUrl,
        title: createdMeta.title,
      });
      setSavedSheetMeta({
        spreadsheetId: createdMeta.spreadsheetId,
        spreadsheetUrl: createdMeta.spreadsheetUrl,
        title: createdMeta.title,
      });
      setConnection(createdMeta);
      setConnectionModalOpen(false);
      await loadSpreadsheet(token, createdMeta.spreadsheetId, false, true);
      showToast('Plantilla limpia creada y conectada en Google Sheets.');
    } catch (err) {
      if (err instanceof SheetsApiError && err.status === 401) {
        clearAccessToken();
        setConnection(null);
        setGoogleNeedsAuth(true);
        return;
      }
      setConnectionModalError(
        err instanceof Error
          ? err.message
          : 'No se pudo crear la hoja de cálculo.'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handleLinkExisting = async (spreadsheetId: string) => {
    const token = getAccessToken();
    if (!token) {
      setGoogleNeedsAuth(true);
      return;
    }
    await loadSpreadsheet(token, spreadsheetId, true, true);
    showToast('Hoja de cálculo vinculada.');
  };

  const handleSyncNow = async () => {
    if (!connection) return;
    const token = getAccessToken();
    if (!token) {
      setConnection(null);
      setGoogleNeedsAuth(true);
      return;
    }
    await loadSpreadsheet(token, connection.spreadsheetId, false, false);
    showToast('Datos sincronizados con Google Sheets.');
  };

  const executeDualMutation = async (
    sheetsAction: (token: string, conn: SheetConnectionInfo) => Promise<void>,
    localAction: () => Promise<OperationalDataset>,
    sheetsSuccessMsg: string,
    localSuccessMsg: string
  ) => {
    if (isSheetsLive && connection) {
      const token = getAccessToken();
      if (!token) {
        setPendingConfirmation(null);
        setConnection(null);
        setGoogleNeedsAuth(true);
        await loadLocalOperationalState();
        return;
      }
      try {
        await sheetsAction(token, connection);
        setPendingConfirmation(null);
        await loadSpreadsheet(token, connection.spreadsheetId, false, false);
        showToast(sheetsSuccessMsg);
      } catch (err) {
        setPendingConfirmation(null);
        if (err instanceof SheetsApiError && err.status === 401) {
          clearAccessToken();
          setConnection(null);
          setGoogleNeedsAuth(true);
          setGoogleAuthError(
            'Tu autorización de Google Sheets expiró. Puedes seguir trabajando en modo local o volver a autorizar.'
          );
          await loadLocalOperationalState();
          return;
        }
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Error al guardar cambios en Google Sheets.'
        );
      }
      return;
    }

    // Modo local en servidor Express (sin requisito de hoja vinculada)
    try {
      const updatedDataset = await localAction();
      setDataset(updatedDataset);
      setPendingConfirmation(null);
      showToast(localSuccessMsg);
    } catch (err) {
      setPendingConfirmation(null);
      setSyncError(
        err instanceof Error
          ? err.message
          : 'Error al guardar el registro en la app.'
      );
    }
  };

  const getTabSheetId = (conn: SheetConnectionInfo, tabName: string): number => {
    const found = conn.tabs.find((t) => t.title === tabName);
    if (!found) {
      throw new Error(`No se encontró la pestaña ${tabName} en la hoja.`);
    }
    return found.sheetId;
  };

  // Ventas handlers
  const handleAddSale = (entry: Omit<DailySaleEntry, 'rowNumber'>) =>
    executeDualMutation(
      (token, conn) =>
        appendSheetRow(token, conn.spreadsheetId, TAB_NAMES.SALES, [
          entry.id,
          entry.fecha,
          entry.categoria,
          entry.ordenes,
          entry.ingresos,
          entry.costoInsumos,
          entry.canal,
          entry.notas,
        ]),
      () => addLocalSale(entry),
      'Venta registrada en Google Sheets.',
      'Venta guardada en la app.'
    );

  const handleUpdateSale = (entry: DailySaleEntry) =>
    executeDualMutation(
      (token, conn) =>
        updateSheetRow(
          token,
          conn.spreadsheetId,
          TAB_NAMES.SALES,
          entry.rowNumber,
          [
            entry.id,
            entry.fecha,
            entry.categoria,
            entry.ordenes,
            entry.ingresos,
            entry.costoInsumos,
            entry.canal,
            entry.notas,
          ]
        ),
      () => updateLocalSale(entry),
      'Venta actualizada en Google Sheets.',
      'Venta actualizada en la app.'
    );

  const handleDeleteSale = (entry: DailySaleEntry) =>
    executeDualMutation(
      (token, conn) =>
        deleteSheetRow(
          token,
          conn.spreadsheetId,
          getTabSheetId(conn, TAB_NAMES.SALES),
          entry.rowNumber
        ),
      () => deleteLocalSale(entry.id),
      'Registro de venta eliminado de Google Sheets.',
      'Registro de venta eliminado de la app.'
    );

  // Inventario handlers
  const handleAddInventory = (item: Omit<InventoryItem, 'rowNumber'>) =>
    executeDualMutation(
      (token, conn) =>
        appendSheetRow(token, conn.spreadsheetId, TAB_NAMES.INVENTORY, [
          item.id,
          item.insumo,
          item.categoria,
          item.stockActual,
          item.unidad,
          item.stockMinimo,
          item.costoUnitario,
          item.proveedor,
          item.ultimaActualizacion,
        ]),
      () => addLocalInventory(item),
      'Insumo agregado al inventario en Google Sheets.',
      'Insumo guardado en el inventario de la app.'
    );

  const handleUpdateInventory = (item: InventoryItem) =>
    executeDualMutation(
      (token, conn) =>
        updateSheetRow(
          token,
          conn.spreadsheetId,
          TAB_NAMES.INVENTORY,
          item.rowNumber,
          [
            item.id,
            item.insumo,
            item.categoria,
            item.stockActual,
            item.unidad,
            item.stockMinimo,
            item.costoUnitario,
            item.proveedor,
            item.ultimaActualizacion,
          ]
        ),
      () => updateLocalInventory(item),
      'Inventario actualizado en Google Sheets.',
      'Inventario actualizado en la app.'
    );

  const handleDeleteInventory = (item: InventoryItem) =>
    executeDualMutation(
      (token, conn) =>
        deleteSheetRow(
          token,
          conn.spreadsheetId,
          getTabSheetId(conn, TAB_NAMES.INVENTORY),
          item.rowNumber
        ),
      () => deleteLocalInventory(item.id),
      'Insumo eliminado de Google Sheets.',
      'Insumo eliminado de la app.'
    );

  // Recetas handlers
  const handleAddRecipe = (rec: Omit<RecipeCostItem, 'rowNumber'>) =>
    executeDualMutation(
      (token, conn) =>
        appendSheetRow(token, conn.spreadsheetId, TAB_NAMES.RECIPES, [
          rec.id,
          rec.platillo,
          rec.categoria,
          rec.porcionesLote,
          rec.costoLote,
          rec.costoPorcion,
          rec.precioVenta,
          rec.ingredientesClave,
        ]),
      () => addLocalRecipe(rec),
      'Receta guardada en Google Sheets.',
      'Receta guardada en la app.'
    );

  const handleUpdateRecipe = (rec: RecipeCostItem) =>
    executeDualMutation(
      (token, conn) =>
        updateSheetRow(
          token,
          conn.spreadsheetId,
          TAB_NAMES.RECIPES,
          rec.rowNumber,
          [
            rec.id,
            rec.platillo,
            rec.categoria,
            rec.porcionesLote,
            rec.costoLote,
            rec.costoPorcion,
            rec.precioVenta,
            rec.ingredientesClave,
          ]
        ),
      () => updateLocalRecipe(rec),
      'Receta actualizada en Google Sheets.',
      'Receta actualizada en la app.'
    );

  const handleDeleteRecipe = (rec: RecipeCostItem) =>
    executeDualMutation(
      (token, conn) =>
        deleteSheetRow(
          token,
          conn.spreadsheetId,
          getTabSheetId(conn, TAB_NAMES.RECIPES),
          rec.rowNumber
        ),
      () => deleteLocalRecipe(rec.id),
      'Receta eliminada de Google Sheets.',
      'Receta eliminada de la app.'
    );

  // Cierre de caja handlers
  const handleAddClosure = (c: Omit<CashClosureItem, 'rowNumber'>) =>
    executeDualMutation(
      (token, conn) =>
        appendSheetRow(token, conn.spreadsheetId, TAB_NAMES.CASH, [
          c.id,
          c.fecha,
          c.turno,
          c.ventasEfectivo,
          c.ventasTarjeta,
          c.ventasTransferencia,
          c.gastosCaja,
          c.efectivoContado,
          c.diferencia,
          c.responsable,
          c.estado,
        ]),
      () => addLocalClosure(c),
      'Cierre de caja registrado en Google Sheets.',
      'Cierre de caja guardado en la app.'
    );

  const handleUpdateClosure = (c: CashClosureItem) =>
    executeDualMutation(
      (token, conn) =>
        updateSheetRow(token, conn.spreadsheetId, TAB_NAMES.CASH, c.rowNumber, [
          c.id,
          c.fecha,
          c.turno,
          c.ventasEfectivo,
          c.ventasTarjeta,
          c.ventasTransferencia,
          c.gastosCaja,
          c.efectivoContado,
          c.diferencia,
          c.responsable,
          c.estado,
        ]),
      () => updateLocalClosure(c),
      'Cierre de caja actualizado en Google Sheets.',
      'Cierre de caja actualizado en la app.'
    );

  const handleDeleteClosure = (c: CashClosureItem) =>
    executeDualMutation(
      (token, conn) =>
        deleteSheetRow(
          token,
          conn.spreadsheetId,
          getTabSheetId(conn, TAB_NAMES.CASH),
          c.rowNumber
        ),
      () => deleteLocalClosure(c.id),
      'Cierre de caja eliminado de Google Sheets.',
      'Cierre de caja eliminado de la app.'
    );

  // Step 1: Express Session Login Gate
  if (!appUser) {
    return (
      <LoginView
        isCheckingSession={isCheckingSession}
        authError={authError}
        onClearError={() => setAuthError(null)}
        onAuthenticated={(authenticatedUser) => {
          setAppUser(authenticatedUser);
          setAuthError(null);
        }}
      />
    );
  }

  // Step 2: Authenticated La fuentecita Back-Office (all 5 tabs immediately accessible)
  const isOperationalTab =
    activeSection === 'resumen' ||
    activeSection === 'inventario' ||
    activeSection === 'reportes';
  const showOptionalBanner =
    isOperationalTab && !bannerDismissed && !isSheetsLive;
  const isInitialLoading =
    (isLoadingLocal || isSyncing) &&
    dataset.sales.length === 0 &&
    dataset.inventory.length === 0 &&
    dataset.recipes.length === 0 &&
    dataset.closures.length === 0;

  return (
    <div className="flex min-h-screen bg-[#fbf9f2] text-[#1b1c18]">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        userRole={appUser.role}
        connection={connection}
        googleNeedsAuth={googleNeedsAuth}
        onConnectGoogle={handleConnectGoogle}
        onOpenConnectionModal={() => {
          setConnectionModalError(null);
          setConnectionModalOpen(true);
        }}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activeSection={activeSection}
          appUser={appUser}
          connection={connection}
          googleNeedsAuth={googleNeedsAuth}
          isSyncing={isSyncing}
          onSyncNow={handleSyncNow}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onLogout={handleLogout}
        />

        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {syncError && isOperationalTab && (
            <div className="mb-6 flex items-start justify-between gap-4 rounded-2xl border border-[#a83b2e]/30 bg-[#ffdad6]/50 px-5 py-4 text-sm text-[#93000a]">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">Error de sincronización</p>
                  <p className="mt-0.5 text-xs">{syncError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSyncError(null)}
                className="text-xs font-semibold underline"
              >
                Ocultar
              </button>
            </div>
          )}

          {showOptionalBanner && (
            <SheetsOptionalBanner
              googleNeedsAuth={googleNeedsAuth}
              isConnectingGoogle={isConnectingGoogle}
              googleError={googleAuthError}
              savedSheetMeta={savedSheetMeta}
              onConnectGoogle={handleConnectGoogle}
              onOpenConnectionModal={() => {
                setConnectionModalError(null);
                setConnectionModalOpen(true);
              }}
              onDismiss={() => setBannerDismissed(true)}
              onClearGoogleError={() => setGoogleAuthError(null)}
            />
          )}

          {activeSection === 'usuarios' ? (
            <UsersManagementView
              currentUser={appUser}
              onNotify={showToast}
            />
          ) : activeSection === 'pagos' ? (
            <PaymentSettingsView
              userRole={appUser.role}
              onNotify={showToast}
            />
          ) : (
            <>
              {activeSection === 'resumen' && (
                <OverviewView
                  sales={dataset.sales}
                  isLoading={isInitialLoading}
                  isSheetsLive={isSheetsLive}
                  onAddSale={handleAddSale}
                  onUpdateSale={handleUpdateSale}
                  onDeleteSale={handleDeleteSale}
                  requestConfirmation={setPendingConfirmation}
                />
              )}

              {activeSection === 'inventario' && (
                <InventoryRecipesView
                  inventory={dataset.inventory}
                  recipes={dataset.recipes}
                  isLoading={isInitialLoading}
                  isSheetsLive={isSheetsLive}
                  onAddInventory={handleAddInventory}
                  onUpdateInventory={handleUpdateInventory}
                  onDeleteInventory={handleDeleteInventory}
                  onAddRecipe={handleAddRecipe}
                  onUpdateRecipe={handleUpdateRecipe}
                  onDeleteRecipe={handleDeleteRecipe}
                  requestConfirmation={setPendingConfirmation}
                />
              )}

              {activeSection === 'reportes' && (
                <CashReportsView
                  closures={dataset.closures}
                  isLoading={isInitialLoading}
                  isSheetsLive={isSheetsLive}
                  onAddClosure={handleAddClosure}
                  onUpdateClosure={handleUpdateClosure}
                  onDeleteClosure={handleDeleteClosure}
                  requestConfirmation={setPendingConfirmation}
                />
              )}
            </>
          )}
        </main>
      </div>

      <SheetConnectionModal
        isOpen={connectionModalOpen}
        onClose={() => setConnectionModalOpen(false)}
        currentConnection={connection}
        onCreateTemplate={handleCreateTemplate}
        onLinkExisting={handleLinkExisting}
        onTokenExpired={() => {
          clearAccessToken();
          setConnection(null);
          setGoogleNeedsAuth(true);
          setConnectionModalOpen(false);
          setGoogleAuthError(
            'Tu autorización de Google Drive y Sheets expiró. Vuelve a conectar Google.'
          );
          void loadLocalOperationalState();
        }}
        isWorking={isSyncing}
        errorMessage={connectionModalError}
      />

      <ConfirmMutationModal
        pending={pendingConfirmation}
        spreadsheetTitle={connection?.title || 'Google Sheets'}
        isSheetsLive={isSheetsLive}
        onCancel={() => setPendingConfirmation(null)}
      />

      {toastMessage && (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 flex items-center gap-2.5 rounded-xl border border-[#e4dec3] bg-[#334529] px-4 py-3 text-sm font-medium text-white elevation-dialog"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#d3e9c3]" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
