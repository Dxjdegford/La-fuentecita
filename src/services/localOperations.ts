import {
  CashClosureItem,
  DailySaleEntry,
  InventoryItem,
  OperationalDataset,
  RecipeCostItem,
} from '../types/operations';
import { getSessionToken } from './appAuth';

async function opsFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const token = getSessionToken();
  if (!token) {
    throw new Error('Sesión no autenticada.');
  }

  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...((init.headers as Record<string, string>) || {}),
    },
  });

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      body?.error || `Error al guardar datos operativos (${res.status}).`
    );
  }

  return body as T;
}

export async function fetchLocalOperationalData(): Promise<OperationalDataset> {
  const res = await opsFetch<{ dataset: OperationalDataset }>(
    '/api/operations/data',
    { method: 'GET' }
  );
  return res.dataset;
}

export async function clearLocalOperationalData(): Promise<OperationalDataset> {
  const res = await opsFetch<{ dataset: OperationalDataset }>(
    '/api/operations/clear',
    { method: 'POST' }
  );
  return res.dataset;
}

export async function addLocalSale(
  entry: Omit<DailySaleEntry, 'rowNumber'>
): Promise<OperationalDataset> {
  const res = await opsFetch<{ dataset: OperationalDataset }>(
    '/api/operations/sales',
    { method: 'POST', body: JSON.stringify(entry) }
  );
  return res.dataset;
}

export async function updateLocalSale(
  entry: DailySaleEntry
): Promise<OperationalDataset> {
  const res = await opsFetch<{ dataset: OperationalDataset }>(
    `/api/operations/sales/${encodeURIComponent(entry.id)}`,
    { method: 'PUT', body: JSON.stringify(entry) }
  );
  return res.dataset;
}

export async function deleteLocalSale(id: string): Promise<OperationalDataset> {
  const res = await opsFetch<{ dataset: OperationalDataset }>(
    `/api/operations/sales/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
  return res.dataset;
}

export async function addLocalInventory(
  item: Omit<InventoryItem, 'rowNumber'>
): Promise<OperationalDataset> {
  const res = await opsFetch<{ dataset: OperationalDataset }>(
    '/api/operations/inventory',
    { method: 'POST', body: JSON.stringify(item) }
  );
  return res.dataset;
}

export async function updateLocalInventory(
  item: InventoryItem
): Promise<OperationalDataset> {
  const res = await opsFetch<{ dataset: OperationalDataset }>(
    `/api/operations/inventory/${encodeURIComponent(item.id)}`,
    { method: 'PUT', body: JSON.stringify(item) }
  );
  return res.dataset;
}

export async function deleteLocalInventory(
  id: string
): Promise<OperationalDataset> {
  const res = await opsFetch<{ dataset: OperationalDataset }>(
    `/api/operations/inventory/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
  return res.dataset;
}

export async function addLocalRecipe(
  rec: Omit<RecipeCostItem, 'rowNumber'>
): Promise<OperationalDataset> {
  const res = await opsFetch<{ dataset: OperationalDataset }>(
    '/api/operations/recipes',
    { method: 'POST', body: JSON.stringify(rec) }
  );
  return res.dataset;
}

export async function updateLocalRecipe(
  rec: RecipeCostItem
): Promise<OperationalDataset> {
  const res = await opsFetch<{ dataset: OperationalDataset }>(
    `/api/operations/recipes/${encodeURIComponent(rec.id)}`,
    { method: 'PUT', body: JSON.stringify(rec) }
  );
  return res.dataset;
}

export async function deleteLocalRecipe(
  id: string
): Promise<OperationalDataset> {
  const res = await opsFetch<{ dataset: OperationalDataset }>(
    `/api/operations/recipes/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
  return res.dataset;
}

export async function addLocalClosure(
  closure: Omit<CashClosureItem, 'rowNumber'>
): Promise<OperationalDataset> {
  const res = await opsFetch<{ dataset: OperationalDataset }>(
    '/api/operations/closures',
    { method: 'POST', body: JSON.stringify(closure) }
  );
  return res.dataset;
}

export async function updateLocalClosure(
  closure: CashClosureItem
): Promise<OperationalDataset> {
  const res = await opsFetch<{ dataset: OperationalDataset }>(
    `/api/operations/closures/${encodeURIComponent(closure.id)}`,
    { method: 'PUT', body: JSON.stringify(closure) }
  );
  return res.dataset;
}

export async function deleteLocalClosure(
  id: string
): Promise<OperationalDataset> {
  const res = await opsFetch<{ dataset: OperationalDataset }>(
    `/api/operations/closures/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
  return res.dataset;
}
