import { PaymentConfig, PublicPaymentInfo } from '../types/operations';
import { clearSessionToken, getSessionToken } from './appAuth';

async function authFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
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
    if (res.status === 401) {
      clearSessionToken();
    }
    throw new Error(
      body?.error || `Error al procesar datos de pago (${res.status}).`
    );
  }
  return body as T;
}

export async function fetchPaymentConfig(
  _canInitialize?: boolean
): Promise<PaymentConfig> {
  const res = await authFetch<{ config: PaymentConfig }>('/api/payment-config');
  return res.config;
}

export async function updatePaymentConfig(
  payload: Omit<PaymentConfig, 'accessToken' | 'updatedAt'>,
  _currentAccessToken?: string
): Promise<PaymentConfig> {
  const res = await authFetch<{ config: PaymentConfig }>('/api/payment-config', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return res.config;
}

export async function rotatePaymentAccessToken(
  _currentConfig?: PaymentConfig
): Promise<PaymentConfig> {
  const res = await authFetch<{ config: PaymentConfig }>(
    '/api/payment-config/rotate-token',
    { method: 'POST' }
  );
  return res.config;
}

export async function fetchPublicPaymentInfo(
  accessToken: string,
  mesa?: string
): Promise<PublicPaymentInfo> {
  const params = new URLSearchParams({
    k: accessToken.trim(),
  });
  if (mesa?.trim()) {
    params.set('mesa', mesa.trim());
  }

  const res = await fetch(`/api/public/payment-info?${params.toString()}`);
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.info) {
    throw new Error(
      body?.error ||
        'Acceso exclusivo para clientes mediante el código QR o etiqueta NFC oficial de La fuentecita.'
    );
  }
  return body.info as PublicPaymentInfo;
}
