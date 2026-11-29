import {
  CashClosureItem,
  DailySaleEntry,
  InventoryItem,
  OperationalDataset,
  RecipeCostItem,
  SheetConnectionInfo,
  SheetTabMeta,
} from '../types/operations';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export const TAB_NAMES = {
  SALES: 'Ventas_Diarias',
  INVENTORY: 'Inventario',
  RECIPES: 'Recetas_Costos',
  CASH: 'Cierre_Caja',
} as const;

export const TAB_HEADERS: Record<string, string[]> = {
  [TAB_NAMES.SALES]: [
    'ID',
    'Fecha',
    'Categoria',
    'Ordenes',
    'Ingresos',
    'Costo_Insumos',
    'Canal',
    'Notas',
  ],
  [TAB_NAMES.INVENTORY]: [
    'ID',
    'Insumo',
    'Categoria',
    'Stock_Actual',
    'Unidad',
    'Stock_Minimo',
    'Costo_Unitario',
    'Proveedor',
    'Ultima_Actualizacion',
  ],
  [TAB_NAMES.RECIPES]: [
    'ID',
    'Platillo',
    'Categoria',
    'Porciones_Lote',
    'Costo_Lote',
    'Costo_Porcion',
    'Precio_Venta',
    'Ingredientes_Clave',
  ],
  [TAB_NAMES.CASH]: [
    'ID',
    'Fecha',
    'Turno',
    'Ventas_Efectivo',
    'Ventas_Tarjeta',
    'Ventas_Transferencia',
    'Gastos_Caja',
    'Efectivo_Contado',
    'Diferencia',
    'Responsable',
    'Estado',
  ],
};

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function sheetsFetch<T>(
  url: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let message = `Error ${res.status} al comunicarse con Google Sheets`;
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) {
        message = errBody.error.message;
      }
    } catch {
      // Ignore JSON parse error on error response
    }
    throw new SheetsApiError(message, res.status);
  }

  return res.json() as Promise<T>;
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

function parseNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val !== 'string') return 0;
  const cleaned = val
    .replace(/\$/g, '')
    .replace(/MXN/gi, '')
    .replace(/USD/gi, '')
    .replace(/\s+/g, '')
    .trim();
  if (!cleaned) return 0;

  // Handle commas used as thousands separators vs decimals cleanly
  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    normalized = cleaned.replace(/,/g, '');
  } else if (cleaned.includes(',') && !cleaned.includes('.')) {
    const parts = cleaned.split(',');
    if (parts[1] && parts[1].length <= 2) {
      normalized = cleaned.replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SheetConnectionInfo> {
  const data = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
    sheets: Array<{ properties: { sheetId: number; title: string } }>;
  }>(
    `${SHEETS_API_BASE}/${spreadsheetId}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)`,
    accessToken
  );

  const tabs: SheetTabMeta[] = (data.sheets || []).map((s) => ({
    sheetId: s.properties.sheetId,
    title: s.properties.title,
  }));

  return {
    spreadsheetId: data.spreadsheetId,
    spreadsheetUrl:
      data.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    title: data.properties?.title || 'Hoja de Cálculo Conectada',
    tabs,
    lastSyncedAt: new Date().toISOString(),
  };
}

export async function ensureMissingTabs(
  accessToken: string,
  spreadsheetId: string,
  missingTabs: string[]
): Promise<void> {
  if (missingTabs.length === 0) return;

  await sheetsFetch(`${SHEETS_API_BASE}/${spreadsheetId}:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      requests: missingTabs.map((title) => ({
        addSheet: {
          properties: {
            title,
            gridProperties: { frozenRowCount: 1 },
          },
        },
      })),
    }),
  });

  await sheetsFetch(`${SHEETS_API_BASE}/${spreadsheetId}/values:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data: missingTabs.map((tab) => ({
        range: `'${tab}'!A1`,
        values: [TAB_HEADERS[tab]],
      })),
    }),
  });
}

export async function createTemplateSpreadsheet(
  accessToken: string,
  customTitle = 'La fuentecita — Gestión Operativa'
): Promise<SheetConnectionInfo> {
  const created = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
    sheets: Array<{ properties: { sheetId: number; title: string } }>;
  }>(SHEETS_API_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        title: customTitle.trim() || 'La fuentecita — Gestión Operativa',
        locale: 'es_MX',
      },
      sheets: Object.values(TAB_NAMES).map((title) => ({
        properties: {
          title,
          gridProperties: { frozenRowCount: 1 },
        },
      })),
    }),
  });

  const spreadsheetId = created.spreadsheetId;
  const tabs: SheetTabMeta[] = (created.sheets || []).map((s) => ({
    sheetId: s.properties.sheetId,
    title: s.properties.title,
  }));

  await sheetsFetch(`${SHEETS_API_BASE}/${spreadsheetId}/values:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data: [
        { range: `'${TAB_NAMES.SALES}'!A1`, values: [TAB_HEADERS[TAB_NAMES.SALES]] },
        { range: `'${TAB_NAMES.INVENTORY}'!A1`, values: [TAB_HEADERS[TAB_NAMES.INVENTORY]] },
        { range: `'${TAB_NAMES.RECIPES}'!A1`, values: [TAB_HEADERS[TAB_NAMES.RECIPES]] },
        { range: `'${TAB_NAMES.CASH}'!A1`, values: [TAB_HEADERS[TAB_NAMES.CASH]] },
      ],
    }),
  });

  // Format header rows cleanly with Heritage Hearth Olive background
  const styleRequests = tabs.map((tab) => ({
    repeatCell: {
      range: {
        sheetId: tab.sheetId,
        startRowIndex: 0,
        endRowIndex: 1,
      },
      cell: {
        userEnteredFormat: {
          backgroundColor: { red: 0.2, green: 0.27, blue: 0.16 },
          textFormat: {
            foregroundColor: { red: 0.98, green: 0.98, blue: 0.95 },
            bold: true,
            fontSize: 10,
          },
        },
      },
      fields: 'userEnteredFormat(backgroundColor,textFormat)',
    },
  }));

  await sheetsFetch(`${SHEETS_API_BASE}/${spreadsheetId}:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({ requests: styleRequests }),
  });

  return {
    spreadsheetId,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    title: created.properties?.title || customTitle,
    tabs,
    lastSyncedAt: new Date().toISOString(),
  };
}

export async function fetchAllOperationalData(
  accessToken: string,
  spreadsheetId: string,
  availableTabTitles: string[]
): Promise<OperationalDataset> {
  const targetTabs = Object.values(TAB_NAMES).filter((t) =>
    availableTabTitles.includes(t)
  );

  if (targetTabs.length === 0) {
    return { sales: [], inventory: [], recipes: [], closures: [] };
  }

  const rangesQuery = targetTabs
    .map((tab) => `ranges=${encodeURIComponent(`'${tab}'!A1:Z500`)}`)
    .join('&');

  const batchResult = await sheetsFetch<{
    valueRanges: Array<{ range: string; values?: string[][] }>;
  }>(
    `${SHEETS_API_BASE}/${spreadsheetId}/values:batchGet?${rangesQuery}`,
    accessToken
  );

  const byTab = new Map<string, string[][]>();
  (batchResult.valueRanges || []).forEach((vr, idx) => {
    const tab = targetTabs[idx];
    byTab.set(tab, vr.values || []);
  });

  const salesRows = (byTab.get(TAB_NAMES.SALES) || []).slice(1);
  const sales: DailySaleEntry[] = salesRows
    .map((row, index) => ({
      id: (row[0] || `V-${index + 1}`).trim(),
      fecha: (row[1] || '').trim(),
      categoria: (row[2] || 'General').trim(),
      ordenes: parseNumber(row[3]),
      ingresos: parseNumber(row[4]),
      costoInsumos: parseNumber(row[5]),
      canal: (row[6] || 'Salón').trim(),
      notas: (row[7] || '').trim(),
      rowNumber: index + 2,
    }))
    .filter((item) => item.fecha || item.ingresos > 0 || item.ordenes > 0);

  const inventoryRows = (byTab.get(TAB_NAMES.INVENTORY) || []).slice(1);
  const inventory: InventoryItem[] = inventoryRows
    .map((row, index) => ({
      id: (row[0] || `INV-${index + 1}`).trim(),
      insumo: (row[1] || '').trim(),
      categoria: (row[2] || 'Despensa').trim(),
      stockActual: parseNumber(row[3]),
      unidad: (row[4] || 'kg').trim(),
      stockMinimo: parseNumber(row[5]),
      costoUnitario: parseNumber(row[6]),
      proveedor: (row[7] || '').trim(),
      ultimaActualizacion: (row[8] || '').trim(),
      rowNumber: index + 2,
    }))
    .filter((item) => item.insumo.length > 0);

  const recipeRows = (byTab.get(TAB_NAMES.RECIPES) || []).slice(1);
  const recipes: RecipeCostItem[] = recipeRows
    .map((row, index) => {
      const porcionesLote = Math.max(1, parseNumber(row[3]));
      const costoLote = parseNumber(row[4]);
      const costoPorcionRaw = parseNumber(row[5]);
      return {
        id: (row[0] || `REC-${index + 1}`).trim(),
        platillo: (row[1] || '').trim(),
        categoria: (row[2] || 'Platos de Fondo').trim(),
        porcionesLote,
        costoLote,
        costoPorcion:
          costoPorcionRaw > 0
            ? costoPorcionRaw
            : Number((costoLote / porcionesLote).toFixed(2)),
        precioVenta: parseNumber(row[6]),
        ingredientesClave: (row[7] || '').trim(),
        rowNumber: index + 2,
      };
    })
    .filter((item) => item.platillo.length > 0);

  const cashRows = (byTab.get(TAB_NAMES.CASH) || []).slice(1);
  const closures: CashClosureItem[] = cashRows
    .map((row, index) => {
      const ventasEfectivo = parseNumber(row[3]);
      const gastosCaja = parseNumber(row[6]);
      const efectivoContado = parseNumber(row[7]);
      const diferenciaRaw =
        row[8] !== undefined && row[8] !== ''
          ? parseNumber(row[8])
          : Number((efectivoContado - (ventasEfectivo - gastosCaja)).toFixed(2));
      return {
        id: (row[0] || `CAJ-${index + 1}`).trim(),
        fecha: (row[1] || '').trim(),
        turno: (row[2] || 'Completo').trim(),
        ventasEfectivo,
        ventasTarjeta: parseNumber(row[4]),
        ventasTransferencia: parseNumber(row[5]),
        gastosCaja,
        efectivoContado,
        diferencia: diferenciaRaw,
        responsable: (row[9] || '').trim(),
        estado: (row[10] || 'Cuadrado').trim(),
        rowNumber: index + 2,
      };
    })
    .filter((item) => item.fecha.length > 0 || item.responsable.length > 0);

  return { sales, inventory, recipes, closures };
}

export async function appendSheetRow(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  values: (string | number)[]
): Promise<void> {
  const range = encodeURIComponent(`'${tabName}'!A:Z`);
  await sheetsFetch(
    `${SHEETS_API_BASE}/${spreadsheetId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ values: [values] }),
    }
  );
}

export async function appendSheetRowsBatch(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  rows: (string | number)[][]
): Promise<void> {
  if (rows.length === 0) return;
  const range = encodeURIComponent(`'${tabName}'!A:Z`);
  await sheetsFetch(
    `${SHEETS_API_BASE}/${spreadsheetId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ values: rows }),
    }
  );
}

export async function updateSheetRow(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  rowNumber: number,
  values: (string | number)[]
): Promise<void> {
  const range = encodeURIComponent(`'${tabName}'!A${rowNumber}:Z${rowNumber}`);
  await sheetsFetch(
    `${SHEETS_API_BASE}/${spreadsheetId}/values/${range}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values: [values] }),
    }
  );
}

export async function deleteSheetRow(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  rowNumber: number
): Promise<void> {
  await sheetsFetch(`${SHEETS_API_BASE}/${spreadsheetId}:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId,
              dimension: 'ROWS',
              startIndex: rowNumber - 1,
              endIndex: rowNumber,
            },
          },
        },
      ],
    }),
  });
}
