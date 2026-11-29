import { useCallback, useEffect, useState } from 'react';
import {
  Banknote,
  Building2,
  Check,
  Copy,
  CreditCard,
  Lock,
  MessageCircle,
  Nfc,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { fetchPublicPaymentInfo } from '../services/paymentApi';
import { PublicPaymentInfo } from '../types/operations';
import { BrandLogo } from './BrandLogo';

interface CustomerPaymentViewProps {
  token: string;
  mesa?: string;
  via?: string;
}

export function CustomerPaymentView({
  token,
  mesa,
  via,
}: CustomerPaymentViewProps) {
  const [info, setInfo] = useState<PublicPaymentInfo | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(token));
  const [errorMessage, setErrorMessage] = useState<string | null>(
    token
      ? null
      : 'Esta ventana es exclusiva para clientes que escanean el código QR o acercan su teléfono a la etiqueta NFC de La fuentecita.'
  );
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const loadInfo = useCallback(async () => {
    if (!token.trim()) {
      setIsLoading(false);
      setErrorMessage(
        'Esta ventana es exclusiva para clientes que escanean el código QR o acercan su teléfono a la etiqueta NFC de La fuentecita.'
      );
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await fetchPublicPaymentInfo(token, mesa);
      setInfo(data);
    } catch (err) {
      setInfo(null);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'No se pudo validar el acceso QR o NFC.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [token, mesa]);

  useEffect(() => {
    loadInfo();
  }, [loadInfo]);

  const handleCopy = async (field: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2200);
    } catch {
      // Fallback silencioso si el navegador bloquea el portapapeles
    }
  };

  const viaLabel =
    via === 'nfc'
      ? 'Acceso verificado por etiqueta NFC'
      : 'Acceso verificado por código QR';

  const cleanWhatsappDigits = info?.whatsappNumber
    ? info.whatsappNumber.replace(/\D/g, '')
    : '';

  const whatsappText = info
    ? `Hola ${info.businessName}, envío mi comprobante de transferencia${
        info.mesa ? ` (${info.mesa})` : ''
      }.`
    : '';

  const whatsappHref =
    cleanWhatsappDigits.length >= 8
      ? `https://wa.me/${cleanWhatsappDigits}?text=${encodeURIComponent(
          whatsappText
        )}`
      : null;

  return (
    <div className="min-h-screen bg-[#fbf9f2] px-4 py-6 text-[#1b1c18] sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-[540px]">
        {/* Encabezado de marca aislado para cliente */}
        <header className="mb-6 flex flex-col items-center text-center">
          <BrandLogo size={64} />
          <h1 className="font-heritage mt-3 text-3xl font-semibold tracking-tight text-[#1b1c18]">
            {info?.businessName || 'La fuentecita'}
          </h1>
          <p className="mt-1 text-sm text-[#444840]">
            Ventana de pago para clientes
          </p>
        </header>

        {isLoading ? (
          <div className="rounded-3xl border border-[#e4dec3] bg-[#fcfbf7] p-8 text-center elevation-card">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f0eee7] text-[#334529]">
              <RefreshCw className="h-6 w-6 animate-spin" />
            </div>
            <p className="mt-4 text-sm font-semibold text-[#1b1c18]">
              Verificando acceso de pago...
            </p>
            <p className="mt-1 text-xs text-[#74786f]">
              Validando código QR o etiqueta NFC con el establecimiento.
            </p>
          </div>
        ) : errorMessage || !info ? (
          <div className="rounded-3xl border border-[#e4dec3] bg-[#fcfbf7] p-7 text-center elevation-card sm:p-8">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ffdad6]/70 text-[#a83b2e]">
              <Lock className="h-7 w-7" />
            </div>
            <h2 className="font-heritage mt-4 text-2xl font-semibold text-[#1b1c18]">
              Acceso restringido
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#444840]">
              {errorMessage}
            </p>
            <div className="mt-6 rounded-2xl border border-[#e4dec3] bg-[#f6f4ed] p-4 text-left text-xs text-[#444840]">
              <div className="flex items-start gap-2.5">
                <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-[#334529]" />
                <span>
                  Solicita al personal el código QR oficial en tu mesa o caja, o
                  acerca tu celular a la etiqueta NFC autorizada.
                </span>
              </div>
            </div>
            {token && (
              <button
                type="button"
                onClick={loadInfo}
                className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#4a5d3f] bg-[#fcfbf7] px-5 py-2.5 text-sm font-semibold text-[#334529] transition-colors hover:bg-[#f0eee7]"
              >
                <RefreshCw className="h-4 w-4" />
                Reintentar verificación
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Banda de verificación y mesa */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e4dec3] bg-[#f0eee7] px-4 py-3 text-xs font-medium text-[#334529]">
              <span className="inline-flex items-center gap-2">
                {via === 'nfc' ? (
                  <Nfc className="h-4 w-4 shrink-0" />
                ) : (
                  <QrCode className="h-4 w-4 shrink-0" />
                )}
                <span>{viaLabel}</span>
              </span>
              {info.mesa && (
                <span className="rounded-lg bg-[#334529] px-2.5 py-1 text-xs font-semibold text-white">
                  {info.mesa}
                </span>
              )}
            </div>

            {/* Datos de transferencia bancaria */}
            {info.transferEnabled && (
              <section className="rounded-3xl border border-[#e4dec3] bg-[#fcfbf7] p-6 elevation-card sm:p-7">
                <div className="flex items-center gap-3 border-b border-[#e4dec3] pb-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#334529] text-white">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-heritage text-xl font-semibold text-[#1b1c18]">
                      Transferencia Bancaria (SPEI)
                    </h2>
                    <p className="text-xs text-[#74786f]">
                      Copia los datos directamente en la app de tu banco
                    </p>
                  </div>
                </div>

                <div className="mt-5 space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-2xl border border-[#e4dec3] bg-[#fbf9f2] p-3.5">
                      <p className="text-[11px] font-semibold tracking-wide text-[#74786f] uppercase">
                        Banco
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[#1b1c18]">
                        {info.bankName || 'Por confirmar en caja'}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#e4dec3] bg-[#fbf9f2] p-3.5">
                      <p className="text-[11px] font-semibold tracking-wide text-[#74786f] uppercase">
                        Beneficiario / Titular
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[#1b1c18]">
                        {info.accountHolder || info.businessName}
                      </p>
                    </div>
                  </div>

                  {info.clabe && (
                    <div className="rounded-2xl border border-[#4a5d3f]/30 bg-[#f6f4ed] p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold tracking-wide text-[#4a5d3f] uppercase">
                            CLABE Interbancaria
                          </p>
                          <p className="mt-1 break-all font-mono text-base font-bold tracking-wider text-[#1b1c18] tabular-nums sm:text-lg">
                            {info.clabe}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy('clabe', info.clabe)}
                          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[#334529] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#27361f]"
                        >
                          {copiedField === 'clabe' ? (
                            <>
                              <Check className="h-4 w-4 text-[#d3e9c3]" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-4 w-4" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {info.accountNumber && (
                    <div className="rounded-2xl border border-[#e4dec3] bg-[#fbf9f2] p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold tracking-wide text-[#74786f] uppercase">
                            Número de cuenta o tarjeta
                          </p>
                          <p className="mt-1 break-all font-mono text-sm font-semibold text-[#1b1c18] tabular-nums">
                            {info.accountNumber}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy('account', info.accountNumber)
                          }
                          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[#d8d1c0] bg-[#fcfbf7] px-3.5 py-2 text-xs font-semibold text-[#1b1c18] transition-colors hover:bg-[#f0eee7]"
                        >
                          {copiedField === 'account' ? (
                            <>
                              <Check className="h-4 w-4 text-[#334529]" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-4 w-4" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {(info.referenceHint || info.mesa) && (
                    <div className="rounded-2xl border border-[#e4dec3] bg-[#fbf9f2] p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold tracking-wide text-[#74786f] uppercase">
                            Concepto / Referencia sugerida
                          </p>
                          <p className="mt-1 text-sm font-semibold text-[#1b1c18]">
                            {info.mesa
                              ? `${info.referenceHint || 'Consumo'} - ${info.mesa}`
                              : info.referenceHint}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              'reference',
                              info.mesa
                                ? `${info.referenceHint || 'Consumo'} - ${info.mesa}`
                                : info.referenceHint
                            )
                          }
                          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[#d8d1c0] bg-[#fcfbf7] px-3.5 py-2 text-xs font-semibold text-[#1b1c18] transition-colors hover:bg-[#f0eee7]"
                        >
                          {copiedField === 'reference' ? (
                            <>
                              <Check className="h-4 w-4 text-[#334529]" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-4 w-4" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Otros métodos aceptados */}
            <section className="rounded-3xl border border-[#e4dec3] bg-[#fcfbf7] p-5 elevation-card">
              <p className="text-xs font-semibold tracking-wide text-[#74786f] uppercase">
                Otros métodos aceptados en establecimiento
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div
                  className={`flex items-center gap-2.5 rounded-2xl border p-3.5 ${
                    info.cardEnabled
                      ? 'border-[#e4dec3] bg-[#fbf9f2] text-[#1b1c18]'
                      : 'border-[#e4dec3]/60 bg-[#f6f4ed] text-[#74786f]'
                  }`}
                >
                  <CreditCard className="h-4 w-4 shrink-0 text-[#4a5d3f]" />
                  <div>
                    <p className="text-xs font-semibold">Tarjeta</p>
                    <p className="text-[11px]">
                      {info.cardEnabled ? 'Aceptada en mesa/caja' : 'No disponible'}
                    </p>
                  </div>
                </div>
                <div
                  className={`flex items-center gap-2.5 rounded-2xl border p-3.5 ${
                    info.cashEnabled
                      ? 'border-[#e4dec3] bg-[#fbf9f2] text-[#1b1c18]'
                      : 'border-[#e4dec3]/60 bg-[#f6f4ed] text-[#74786f]'
                  }`}
                >
                  <Banknote className="h-4 w-4 shrink-0 text-[#4a5d3f]" />
                  <div>
                    <p className="text-xs font-semibold">Efectivo</p>
                    <p className="text-[11px]">
                      {info.cashEnabled ? 'Aceptado en caja' : 'No disponible'}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Notas y envío de comprobante */}
            {(info.notes || whatsappHref) && (
              <section className="rounded-3xl border border-[#e4dec3] bg-[#fcfbf7] p-5 elevation-card">
                {info.notes && (
                  <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[#444840]">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#334529]" />
                    <p>{info.notes}</p>
                  </div>
                )}

                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${
                      info.notes ? 'mt-4' : ''
                    } inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#334529] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#27361f]`}
                  >
                    <MessageCircle className="h-4 w-4" />
                    Enviar comprobante por WhatsApp
                  </a>
                )}
              </section>
            )}

            <footer className="pt-2 text-center text-[11px] text-[#74786f]">
              <p>
                Ventana exclusiva para clientes · {info.businessName} ·
                Actualizado el{' '}
                {new Date(info.updatedAt).toLocaleDateString('es-MX', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })}
              </p>
            </footer>
          </div>
        )}
      </div>
    </div>
  );
}
