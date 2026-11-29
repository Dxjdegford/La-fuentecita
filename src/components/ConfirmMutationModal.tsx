import { useState } from 'react';
import { AlertTriangle, Database, FileSpreadsheet, X } from 'lucide-react';
import { PendingWriteConfirmation } from '../types/operations';

interface ConfirmMutationModalProps {
  pending: PendingWriteConfirmation | null;
  spreadsheetTitle: string;
  isSheetsLive: boolean;
  onCancel: () => void;
}

export function ConfirmMutationModal({
  pending,
  spreadsheetTitle,
  isSheetsLive,
  onCancel,
}: ConfirmMutationModalProps) {
  const [submitting, setSubmitting] = useState(false);

  if (!pending) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await pending.onConfirm();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1b1c18]/45 px-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-mutation-title"
    >
      <div className="w-full max-w-lg rounded-3xl border border-[#e4dec3] bg-[#fcfbf7] p-6 elevation-dialog">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                pending.isDestructive
                  ? 'bg-[#ffdad6] text-[#93000a]'
                  : 'bg-[#f0eee7] text-[#334529]'
              }`}
            >
              {pending.isDestructive ? (
                <AlertTriangle className="h-5 w-5" />
              ) : isSheetsLive ? (
                <FileSpreadsheet className="h-5 w-5" />
              ) : (
                <Database className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2
                id="confirm-mutation-title"
                className="font-heritage text-xl font-semibold text-[#1b1c18]"
              >
                {pending.title}
              </h2>
              <p className="mt-1 text-sm text-[#444840]">
                {pending.description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#444840] transition-colors hover:bg-[#f0eee7] hover:text-[#1b1c18] disabled:opacity-50"
            aria-label="Cerrar confirmación"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 rounded-xl border border-[#e4dec3] bg-[#f6f4ed] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4dec3] pb-2.5 text-xs text-[#444840]">
            <span>
              {pending.resourceLabel ??
                (isSheetsLive
                  ? `Hoja: ${spreadsheetTitle}`
                  : 'Almacenamiento: Base local de la app')}
            </span>
            <span className="font-semibold text-[#334529]">
              Destino: {pending.targetTab}
            </span>
          </div>
          <dl className="mt-3 space-y-2 text-sm">
            {pending.details.map((item) => (
              <div
                key={item.label}
                className="flex items-baseline justify-between gap-4"
              >
                <dt className="text-[#444840]">{item.label}</dt>
                <dd className="text-right font-semibold text-[#1b1c18] tabular-nums">
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="min-h-[44px] rounded-lg border border-[#4a5d3f] px-5 py-2.5 text-sm font-semibold text-[#334529] transition-colors hover:bg-[#334529]/8 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className={`min-h-[44px] rounded-lg px-5 py-2.5 text-sm font-semibold text-white transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 ${
              pending.isDestructive
                ? 'bg-[#a83b2e] hover:bg-[#8d2f24]'
                : 'bg-[#334529] hover:bg-[#27361f]'
            }`}
          >
            {submitting
              ? (pending.submittingLabel ??
                (isSheetsLive
                  ? 'Guardando en Google Sheets...'
                  : 'Guardando en la app...'))
              : pending.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
