import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Lock,
  Nfc,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import {
  fetchPaymentConfig,
  rotatePaymentAccessToken,
  updatePaymentConfig,
} from '../services/paymentApi';
import { PaymentConfig, UserRole } from '../types/operations';

interface PaymentSettingsViewProps {
  userRole: UserRole;
  onNotify: (message: string) => void;
}

interface WebNdefReader {
  write: (message: {
    records: Array<{ recordType: string; data: string }>;
  }) => Promise<void>;
}

declare global {
  interface Window {
    NDEFReader?: new () => WebNdefReader;
  }
}

export function PaymentSettingsView({
  userRole,
  onNotify,
}: PaymentSettingsViewProps) {
  const canEdit = userRole === 'admin' || userRole === 'gerente';

  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Form fields
  const [businessName, setBusinessName] = useState('La fuentecita');
  const [bankName, setBankName] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [clabe, setClabe] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [referenceHint, setReferenceHint] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [transferEnabled, setTransferEnabled] = useState(true);
  const [cardEnabled, setCardEnabled] = useState(true);
  const [cashEnabled, setCashEnabled] = useState(true);
  const [qrNfcEnabled, setQrNfcEnabled] = useState(true);

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // QR & NFC generator state
  const [mesaTag, setMesaTag] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedType, setCopiedType] = useState<'qr' | 'nfc' | null>(null);

  // Web NFC state
  const [isWritingNfc, setIsWritingNfc] = useState(false);
  const [nfcStatusMessage, setNfcStatusMessage] = useState<string | null>(null);
  const [nfcErrorMessage, setNfcErrorMessage] = useState<string | null>(null);

  // Token rotation confirmation
  const [confirmRotateOpen, setConfirmRotateOpen] = useState(false);
  const [isRotating, setIsRotating] = useState(false);

  const applyConfigToForm = useCallback((loaded: PaymentConfig) => {
    setConfig(loaded);
    setBusinessName(loaded.businessName);
    setBankName(loaded.bankName);
    setAccountHolder(loaded.accountHolder);
    setClabe(loaded.clabe);
    setAccountNumber(loaded.accountNumber);
    setReferenceHint(loaded.referenceHint);
    setWhatsappNumber(loaded.whatsappNumber);
    setNotes(loaded.notes);
    setTransferEnabled(loaded.transferEnabled);
    setCardEnabled(loaded.cardEnabled);
    setCashEnabled(loaded.cashEnabled);
    setQrNfcEnabled(loaded.qrNfcEnabled);
  }, []);

  const loadConfig = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const loaded = await fetchPaymentConfig(canEdit);
      applyConfigToForm(loaded);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la configuración de pago.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [applyConfigToForm, canEdit]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const { qrUrl, nfcUrl } = useMemo(() => {
    if (!config?.accessToken) {
      return { qrUrl: '', nfcUrl: '' };
    }
    const base = window.location.origin;
    const qrParams = new URLSearchParams({
      pago_cliente: config.accessToken,
      via: 'qr',
    });
    const nfcParams = new URLSearchParams({
      pago_cliente: config.accessToken,
      via: 'nfc',
    });
    const cleanMesa = mesaTag.trim();
    if (cleanMesa) {
      qrParams.set('mesa', cleanMesa);
      nfcParams.set('mesa', cleanMesa);
    }
    return {
      qrUrl: `${base}/?${qrParams.toString()}`,
      nfcUrl: `${base}/?${nfcParams.toString()}`,
    };
  }, [config?.accessToken, mesaTag]);

  useEffect(() => {
    let active = true;
    if (!qrUrl) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(qrUrl, {
      width: 340,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#334529',
        light: '#fcfbf7',
      },
    })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [qrUrl]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      const updated = await updatePaymentConfig(
        {
          businessName: businessName.trim() || 'La fuentecita',
          bankName: bankName.trim(),
          accountHolder: accountHolder.trim(),
          clabe: clabe.trim(),
          accountNumber: accountNumber.trim(),
          referenceHint: referenceHint.trim(),
          whatsappNumber: whatsappNumber.trim(),
          notes: notes.trim(),
          transferEnabled,
          cardEnabled,
          cashEnabled,
          qrNfcEnabled,
        },
        config?.accessToken
      );
      applyConfigToForm(updated);
      onNotify('Datos de pago actualizados correctamente.');
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'No se pudieron guardar los datos de pago.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyUrl = async (type: 'qr' | 'nfc', url: string) => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedType(type);
      setTimeout(() => {
        setCopiedType((prev) => (prev === type ? null : prev));
      }, 2200);
      onNotify(
        type === 'qr'
          ? 'Enlace QR para clientes copiado.'
          : 'Enlace NFC para clientes copiado.'
      );
    } catch {
      onNotify('No se pudo copiar automáticamente al portapapeles.');
    }
  };

  const webNfcSupported = typeof window !== 'undefined' && 'NDEFReader' in window;

  const handleWriteNfcTag = async () => {
    if (!nfcUrl) return;
    setNfcStatusMessage(null);
    setNfcErrorMessage(null);

    const NdefConstructor = window.NDEFReader;
    if (!NdefConstructor) {
      setNfcErrorMessage(
        'Este navegador no soporta grabación NFC directa. Copia el enlace NFC y grábalo con NFC Tools en Android o Atajos en iPhone.'
      );
      return;
    }

    setIsWritingNfc(true);
    try {
      const ndef = new NdefConstructor();
      await ndef.write({
        records: [{ recordType: 'url', data: nfcUrl }],
      });
      setNfcStatusMessage(
        'Etiqueta NFC grabada correctamente con la ventana exclusiva de pago.'
      );
      onNotify('Etiqueta NFC grabada con éxito.');
    } catch (err) {
      setNfcErrorMessage(
        err instanceof Error
          ? `No se pudo grabar la etiqueta NFC: ${err.message}`
          : 'No se pudo completar la escritura NFC. Acerca la etiqueta al lector del teléfono.'
      );
    } finally {
      setIsWritingNfc(false);
    }
  };

  const handleConfirmRotateToken = async () => {
    if (!config) return;
    setIsRotating(true);
    try {
      const updated = await rotatePaymentAccessToken(config);
      applyConfigToForm(updated);
      setConfirmRotateOpen(false);
      onNotify('Código de acceso QR/NFC regenerado.');
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'No se pudo regenerar el código de acceso.'
      );
      setConfirmRotateOpen(false);
    } finally {
      setIsRotating(false);
    }
  };

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-8 text-center">
        <RefreshCw className="mx-auto h-6 w-6 animate-spin text-[#334529]" />
        <p className="mt-3 text-sm font-medium text-[#444840]">
          Cargando datos de pago y accesos QR/NFC...
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-2xl border border-[#a83b2e]/30 bg-[#ffdad6]/40 p-6">
        <div className="flex items-start gap-3 text-[#93000a]">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="text-sm font-semibold">
              No se pudieron cargar los datos de pago
            </p>
            <p className="mt-1 text-xs">{loadError}</p>
            <button
              type="button"
              onClick={loadConfig}
              className="mt-3 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#334529] px-4 py-2 text-xs font-semibold text-white hover:bg-[#27361f]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reintentar
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heritage text-2xl font-semibold text-[#1b1c18] sm:text-3xl">
          Datos de Pago y Acceso QR / NFC
        </h1>
        <p className="mt-1 text-sm text-[#444840]">
          Configura la cuenta de transferencia bancaria y genera el código QR o
          etiqueta NFC para que tus clientes consulten únicamente la ventana de
          pago.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Columna izquierda: Formulario de datos bancarios y métodos */}
        <section className="rounded-3xl border border-[#e4dec3] bg-[#fcfbf7] p-6 elevation-card lg:col-span-7">
          <div className="flex items-center justify-between gap-3 border-b border-[#e4dec3] pb-4">
            <div>
              <h2 className="font-heritage text-xl font-semibold text-[#1b1c18]">
                Transferencia y Métodos Aceptados
              </h2>
              <p className="text-xs text-[#74786f]">
                Información mostrada en la ventana pública de clientes
              </p>
            </div>
            {!canEdit && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#e4dec3] bg-[#f6f4ed] px-2.5 py-1 text-xs font-semibold text-[#444840]">
                <Lock className="h-3.5 w-3.5" />
                Solo lectura
              </span>
            )}
          </div>

          {saveError && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#a83b2e]/30 bg-[#ffdad6]/50 px-4 py-3 text-xs text-[#93000a]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{saveError}</span>
            </div>
          )}

          <form onSubmit={handleSave} className="mt-5 space-y-5">
            {/* Interruptor principal QR / NFC */}
            <label className="flex min-h-[52px] cursor-pointer items-center justify-between gap-4 rounded-2xl border border-[#e4dec3] bg-[#f6f4ed] px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-[#1b1c18]">
                  Habilitar ventana de clientes por QR y NFC
                </p>
                <p className="text-xs text-[#74786f]">
                  Si se desactiva, ningún código QR o NFC podrá mostrar los
                  datos de transferencia.
                </p>
              </div>
              <input
                type="checkbox"
                checked={qrNfcEnabled}
                disabled={!canEdit}
                onChange={(e) => setQrNfcEnabled(e.target.checked)}
                className="h-5 w-5 accent-[#334529]"
              />
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#444840]">
                  Nombre comercial visible
                </label>
                <input
                  type="text"
                  value={businessName}
                  disabled={!canEdit}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="La fuentecita"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#d8d1c0] bg-[#fbf9f2] px-3.5 text-sm text-[#1b1c18] focus:border-[#334529] focus:outline-none disabled:opacity-65"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#444840]">
                  Institución bancaria
                </label>
                <input
                  type="text"
                  value={bankName}
                  disabled={!canEdit}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="Ej. BBVA México / Santander"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#d8d1c0] bg-[#fbf9f2] px-3.5 text-sm text-[#1b1c18] focus:border-[#334529] focus:outline-none disabled:opacity-65"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#444840]">
                Titular / Beneficiario de la cuenta
              </label>
              <input
                type="text"
                value={accountHolder}
                disabled={!canEdit}
                onChange={(e) => setAccountHolder(e.target.value)}
                placeholder="Nombre completo o razón social"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#d8d1c0] bg-[#fbf9f2] px-3.5 text-sm text-[#1b1c18] focus:border-[#334529] focus:outline-none disabled:opacity-65"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#444840]">
                  CLABE Interbancaria (18 dígitos)
                </label>
                <input
                  type="text"
                  value={clabe}
                  disabled={!canEdit}
                  onChange={(e) => setClabe(e.target.value)}
                  placeholder="012180000000000000"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#d8d1c0] bg-[#fbf9f2] px-3.5 font-mono text-sm text-[#1b1c18] tabular-nums focus:border-[#334529] focus:outline-none disabled:opacity-65"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#444840]">
                  Número de cuenta o tarjeta (opcional)
                </label>
                <input
                  type="text"
                  value={accountNumber}
                  disabled={!canEdit}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="Opcional"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#d8d1c0] bg-[#fbf9f2] px-3.5 font-mono text-sm text-[#1b1c18] tabular-nums focus:border-[#334529] focus:outline-none disabled:opacity-65"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#444840]">
                  Concepto / Referencia sugerida
                </label>
                <input
                  type="text"
                  value={referenceHint}
                  disabled={!canEdit}
                  onChange={(e) => setReferenceHint(e.target.value)}
                  placeholder="Ej. Consumo La fuentecita"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#d8d1c0] bg-[#fbf9f2] px-3.5 text-sm text-[#1b1c18] focus:border-[#334529] focus:outline-none disabled:opacity-65"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#444840]">
                  WhatsApp para comprobantes (con lada)
                </label>
                <input
                  type="tel"
                  value={whatsappNumber}
                  disabled={!canEdit}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="Ej. 5215512345678"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#d8d1c0] bg-[#fbf9f2] px-3.5 text-sm text-[#1b1c18] tabular-nums focus:border-[#334529] focus:outline-none disabled:opacity-65"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#444840]">
                Notas e instrucciones para el cliente
              </label>
              <textarea
                rows={3}
                value={notes}
                disabled={!canEdit}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej. Por favor muestra tu comprobante de transferencia al mesero o en caja."
                className="mt-1.5 w-full rounded-xl border border-[#d8d1c0] bg-[#fbf9f2] p-3.5 text-sm text-[#1b1c18] focus:border-[#334529] focus:outline-none disabled:opacity-65"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-[#e4dec3] bg-[#fbf9f2] px-3.5 py-2 text-xs font-semibold text-[#1b1c18]">
                <input
                  type="checkbox"
                  checked={transferEnabled}
                  disabled={!canEdit}
                  onChange={(e) => setTransferEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#334529]"
                />
                <span>Transferencia</span>
              </label>
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-[#e4dec3] bg-[#fbf9f2] px-3.5 py-2 text-xs font-semibold text-[#1b1c18]">
                <input
                  type="checkbox"
                  checked={cardEnabled}
                  disabled={!canEdit}
                  onChange={(e) => setCardEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#334529]"
                />
                <span>Tarjeta</span>
              </label>
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-[#e4dec3] bg-[#fbf9f2] px-3.5 py-2 text-xs font-semibold text-[#1b1c18]">
                <input
                  type="checkbox"
                  checked={cashEnabled}
                  disabled={!canEdit}
                  onChange={(e) => setCashEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#334529]"
                />
                <span>Efectivo</span>
              </label>
            </div>

            {canEdit && (
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#334529] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#27361f] disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  <span>
                    {isSaving ? 'Guardando...' : 'Guardar Datos de Pago'}
                  </span>
                </button>
              </div>
            )}
          </form>
        </section>

        {/* Columna derecha: Generador de Código QR y NFC */}
        <section className="space-y-5 lg:col-span-5">
          <div className="rounded-3xl border border-[#e4dec3] bg-[#fcfbf7] p-6 elevation-card">
            <div className="flex items-center gap-2.5 border-b border-[#e4dec3] pb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f0eee7] text-[#334529]">
                <QrCode className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-heritage text-xl font-semibold text-[#1b1c18]">
                  Acceso Exclusivo QR y NFC
                </h2>
                <p className="text-xs text-[#74786f]">
                  Abre solo la ventana de pago, sin panel administrativo
                </p>
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-semibold text-[#444840]">
                Etiqueta de mesa o punto de cobro (opcional)
              </label>
              <input
                type="text"
                value={mesaTag}
                onChange={(e) => setMesaTag(e.target.value)}
                placeholder="Ej. Mesa 4, Barra o Caja 1"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#d8d1c0] bg-[#fbf9f2] px-3.5 text-sm text-[#1b1c18] focus:border-[#334529] focus:outline-none"
              />
            </div>

            {/* Vista del código QR */}
            <div className="mt-5 flex flex-col items-center rounded-2xl border border-[#e4dec3] bg-[#fbf9f2] p-5 text-center">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Código QR para ventana de pago de clientes"
                  className="h-56 w-56 rounded-xl border border-[#e4dec3] bg-[#fcfbf7] p-2"
                />
              ) : (
                <div className="flex h-56 w-56 items-center justify-center rounded-xl border border-dashed border-[#d8d1c0] text-xs text-[#74786f]">
                  Generando código QR...
                </div>
              )}

              <p className="mt-3 text-xs font-medium text-[#444840]">
                {qrNfcEnabled
                  ? mesaTag.trim()
                    ? `QR activo para: ${mesaTag.trim()}`
                    : 'QR activo para acceso general de clientes'
                  : 'Acceso QR/NFC desactivado actualmente'}
              </p>

              <div className="mt-4 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
                {qrDataUrl && (
                  <a
                    href={qrDataUrl}
                    download={`qr-pago-la-fuentecita${
                      mesaTag.trim()
                        ? `-${mesaTag.trim().toLowerCase().replace(/\s+/g, '-')}`
                        : ''
                    }.png`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#334529] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#27361f]"
                  >
                    <Download className="h-4 w-4" />
                    Descargar QR
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => handleCopyUrl('qr', qrUrl)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#d8d1c0] bg-[#fcfbf7] px-3.5 py-2 text-xs font-semibold text-[#1b1c18] transition-colors hover:bg-[#f0eee7]"
                >
                  {copiedType === 'qr' ? (
                    <>
                      <Check className="h-4 w-4 text-[#334529]" />
                      <span>Enlace copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>Copiar enlace QR</span>
                    </>
                  )}
                </button>
              </div>

              {qrUrl && (
                <a
                  href={qrUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2.5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#4a5d3f]/40 bg-[#f6f4ed] px-4 py-2 text-xs font-semibold text-[#334529] transition-colors hover:bg-[#eae8e1]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Abrir vista previa de cliente
                </a>
              )}
            </div>

            {/* Bloque NFC */}
            <div className="mt-5 rounded-2xl border border-[#e4dec3] bg-[#f6f4ed] p-4">
              <div className="flex items-start gap-2.5">
                <Nfc className="mt-0.5 h-5 w-5 shrink-0 text-[#334529]" />
                <div>
                  <p className="text-sm font-semibold text-[#1b1c18]">
                    Etiqueta NFC para mesas o caja
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#444840]">
                    {webNfcSupported
                      ? 'Graba el enlace directamente en una etiqueta NFC NTAG213/215 desde este navegador.'
                      : 'Copia el enlace NFC y grábalo con cualquier app gratuita como NFC Tools (Android/iOS).'}
                  </p>
                </div>
              </div>

              {nfcStatusMessage && (
                <div className="mt-3 rounded-xl border border-[#4a5d3f]/30 bg-[#d3e9c3]/40 px-3 py-2 text-xs font-medium text-[#27361f]">
                  {nfcStatusMessage}
                </div>
              )}

              {nfcErrorMessage && (
                <div className="mt-3 rounded-xl border border-[#a83b2e]/30 bg-[#ffdad6]/50 px-3 py-2 text-xs text-[#93000a]">
                  {nfcErrorMessage}
                </div>
              )}

              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={handleWriteNfcTag}
                  disabled={isWritingNfc || !nfcUrl}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#d97736] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#b86128] disabled:opacity-60"
                >
                  <Nfc className="h-4 w-4" />
                  {isWritingNfc
                    ? 'Acerca la etiqueta NFC...'
                    : 'Grabar etiqueta NFC'}
                </button>

                <button
                  type="button"
                  onClick={() => handleCopyUrl('nfc', nfcUrl)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#d8d1c0] bg-[#fcfbf7] px-3.5 py-2 text-xs font-semibold text-[#1b1c18] transition-colors hover:bg-[#f0eee7]"
                >
                  {copiedType === 'nfc' ? (
                    <>
                      <Check className="h-4 w-4 text-[#334529]" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>Copiar URL NFC</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Seguridad del token de acceso */}
            {canEdit && (
              <div className="mt-5 rounded-2xl border border-[#e4dec3] bg-[#fbf9f2] p-4">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#334529]" />
                  <div className="flex-1">
                    <p className="text-xs font-semibold text-[#1b1c18]">
                      Llave privada de acceso QR/NFC
                    </p>
                    <p className="mt-0.5 text-xs text-[#74786f]">
                      Los clientes solo pueden entrar con el código vigente. Si
                      cambiaste o extraviaste un QR impreso, regenera la llave.
                    </p>
                  </div>
                </div>

                {confirmRotateOpen ? (
                  <div className="mt-3 rounded-xl border border-[#a83b2e]/30 bg-[#ffdad6]/40 p-3">
                    <p className="text-xs font-semibold text-[#93000a]">
                      Los códigos QR y etiquetas NFC anteriores dejarán de
                      funcionar de inmediato. ¿Continuar?
                    </p>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        onClick={handleConfirmRotateToken}
                        disabled={isRotating}
                        className="min-h-[40px] rounded-lg bg-[#a83b2e] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#8e3024] disabled:opacity-60"
                      >
                        {isRotating ? 'Regenerando...' : 'Sí, regenerar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRotateOpen(false)}
                        disabled={isRotating}
                        className="min-h-[40px] rounded-lg border border-[#d8d1c0] bg-[#fcfbf7] px-3.5 py-1.5 text-xs font-semibold text-[#1b1c18] hover:bg-[#f0eee7]"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmRotateOpen(true)}
                    className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#d8d1c0] bg-[#fcfbf7] px-4 py-2 text-xs font-semibold text-[#444840] transition-colors hover:bg-[#f0eee7] hover:text-[#1b1c18]"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Regenerar código QR y NFC
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
