import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  CashClosureItem,
  PendingWriteConfirmation,
} from '../types/operations';
import {
  downloadCsv,
  formatCurrency,
  formatShortDate,
} from '../utils/formatters';

interface CashReportsViewProps {
  closures: CashClosureItem[];
  isLoading: boolean;
  isSheetsLive?: boolean;
  onAddClosure: (entry: Omit<CashClosureItem, 'rowNumber'>) => Promise<void>;
  onUpdateClosure: (entry: CashClosureItem) => Promise<void>;
  onDeleteClosure: (entry: CashClosureItem) => Promise<void>;
  requestConfirmation: (conf: PendingWriteConfirmation) => void;
}

const SHIFTS = ['Completo', 'Matutino', 'Vespertino'];
const STATUSES = ['Cuadrado', 'Con Diferencia', 'Pendiente'];

export function CashReportsView({
  closures,
  isLoading,
  isSheetsLive = false,
  onAddClosure,
  onUpdateClosure,
  onDeleteClosure,
  requestConfirmation,
}: CashReportsViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CashClosureItem | null>(null);

  const [fecha, setFecha] = useState(() => new Date().toISOString().slice(0, 10));
  const [turno, setTurno] = useState(SHIFTS[0]);
  const [efectivo, setEfectivo] = useState('4500');
  const [tarjeta, setTarjeta] = useState('6200');
  const [transferencia, setTransferencia] = useState('1350');
  const [gastos, setGastos] = useState('250');
  const [contado, setContado] = useState('4250');
  const [responsable, setResponsable] = useState('');
  const [estado, setEstado] = useState(STATUSES[0]);

  const summary = useMemo(() => {
    const totalEfectivo = closures.reduce((a, c) => a + c.ventasEfectivo, 0);
    const totalTarjeta = closures.reduce((a, c) => a + c.ventasTarjeta, 0);
    const totalTransf = closures.reduce((a, c) => a + c.ventasTransferencia, 0);
    const netaDiferencia = closures.reduce((a, c) => a + c.diferencia, 0);
    return { totalEfectivo, totalTarjeta, totalTransf, netaDiferencia };
  }, [closures]);

  const sortedClosures = useMemo(
    () => [...closures].sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [closures]
  );

  const expectedCash =
    (Number(efectivo) || 0) - (Number(gastos) || 0);
  const computedDiff = Number(
    ((Number(contado) || 0) - expectedCash).toFixed(2)
  );

  const openCreate = () => {
    setEditing(null);
    setFecha(new Date().toISOString().slice(0, 10));
    setTurno(SHIFTS[0]);
    setEfectivo('4500');
    setTarjeta('6200');
    setTransferencia('1350');
    setGastos('250');
    setContado('4250');
    setResponsable('');
    setEstado('Cuadrado');
    setModalOpen(true);
  };

  const openEdit = (item: CashClosureItem) => {
    setEditing(item);
    setFecha(item.fecha);
    setTurno(item.turno);
    setEfectivo(String(item.ventasEfectivo));
    setTarjeta(String(item.ventasTarjeta));
    setTransferencia(String(item.ventasTransferencia));
    setGastos(String(item.gastosCaja));
    setContado(String(item.efectivoContado));
    setResponsable(item.responsable);
    setEstado(item.estado);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const vEfectivo = Math.max(0, Number(efectivo) || 0);
    const vTarjeta = Math.max(0, Number(tarjeta) || 0);
    const vTransf = Math.max(0, Number(transferencia) || 0);
    const vGastos = Math.max(0, Number(gastos) || 0);
    const vContado = Math.max(0, Number(contado) || 0);
    const diff = Number((vContado - (vEfectivo - vGastos)).toFixed(2));
    const autoStatus =
      estado === 'Pendiente'
        ? 'Pendiente'
        : Math.abs(diff) < 0.01
        ? 'Cuadrado'
        : 'Con Diferencia';

    setModalOpen(false);

    if (editing) {
      const updated: CashClosureItem = {
        ...editing,
        fecha,
        turno,
        ventasEfectivo: vEfectivo,
        ventasTarjeta: vTarjeta,
        ventasTransferencia: vTransf,
        gastosCaja: vGastos,
        efectivoContado: vContado,
        diferencia: diff,
        responsable: responsable.trim() || 'Encargado de Turno',
        estado: autoStatus,
      };
      requestConfirmation({
        title: 'Confirmar actualización de cierre de caja',
        description: isSheetsLive
          ? 'Se actualizará este arqueo en la pestaña Cierre_Caja de Google Sheets.'
          : 'Se actualizará este arqueo en la base operativa de la app.',
        targetTab: 'Cierre_Caja',
        confirmLabel: 'Guardar cierre',
        details: [
          { label: 'Fecha · Turno', value: `${formatShortDate(updated.fecha)} · ${updated.turno}` },
          { label: 'Total Ventas', value: formatCurrency(vEfectivo + vTarjeta + vTransf) },
          { label: 'Efectivo Contado', value: formatCurrency(vContado) },
          { label: 'Diferencia', value: formatCurrency(diff) },
          { label: 'Estado', value: updated.estado },
        ],
        onConfirm: () => onUpdateClosure(updated),
      });
    } else {
      const created: Omit<CashClosureItem, 'rowNumber'> = {
        id: `CAJ-${Math.floor(10 + Math.random() * 89)}`,
        fecha,
        turno,
        ventasEfectivo: vEfectivo,
        ventasTarjeta: vTarjeta,
        ventasTransferencia: vTransf,
        gastosCaja: vGastos,
        efectivoContado: vContado,
        diferencia: diff,
        responsable: responsable.trim() || 'Encargado de Turno',
        estado: autoStatus,
      };
      requestConfirmation({
        title: 'Confirmar nuevo cierre de caja',
        description: isSheetsLive
          ? 'Se añadirá este arqueo diario a la pestaña Cierre_Caja en Google Sheets.'
          : 'Se guardará este arqueo diario en la base operativa de la app.',
        targetTab: 'Cierre_Caja',
        confirmLabel: 'Registrar cierre',
        details: [
          { label: 'Fecha · Turno', value: `${formatShortDate(created.fecha)} · ${created.turno}` },
          { label: 'Responsable', value: created.responsable },
          { label: 'Efectivo Contado', value: formatCurrency(created.efectivoContado) },
          { label: 'Diferencia', value: formatCurrency(created.diferencia) },
        ],
        onConfirm: () => onAddClosure(created),
      });
    }
  };

  const handleDelete = (item: CashClosureItem) => {
    requestConfirmation({
      title: '¿Eliminar cierre de caja?',
      description: isSheetsLive
        ? 'Se eliminará permanentemente este registro de arqueo en Google Sheets.'
        : 'Se eliminará permanentemente este registro de arqueo de la app.',
      targetTab: 'Cierre_Caja',
      confirmLabel: 'Eliminar cierre',
      isDestructive: true,
      details: [
        { label: 'Registro', value: `${item.id} · Fila ${item.rowNumber}` },
        { label: 'Fecha · Turno', value: `${formatShortDate(item.fecha)} · ${item.turno}` },
        { label: 'Responsable', value: item.responsable },
      ],
      onConfirm: () => onDeleteClosure(item),
    });
  };

  const handleExportCsv = () => {
    downloadCsv(
      `la-fuentecita-cierres-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'ID',
        'Fecha',
        'Turno',
        'Efectivo',
        'Tarjeta',
        'Transferencia',
        'Gastos_Caja',
        'Efectivo_Contado',
        'Diferencia',
        'Responsable',
        'Estado',
      ],
      sortedClosures.map((c) => [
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
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heritage text-2xl font-semibold text-[#1b1c18] sm:text-3xl">
            Reportes Diarios y Conciliación de Caja
          </h1>
          <p className="mt-1 text-sm text-[#444840]">
            {isSheetsLive
              ? 'Arqueo por turno sincronizado con la pestaña Cierre_Caja.'
              : 'Arqueo por turno guardado en Cierre_Caja dentro de la app.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={sortedClosures.length === 0}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#4a5d3f] px-4 py-2 text-sm font-semibold text-[#334529] transition-colors hover:bg-[#334529]/8 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#d97736] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#b85f25] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Registrar Cierre de Caja
          </button>
        </div>
      </div>

      {/* KPIs de Caja */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-5 elevation-card">
          <p className="text-xs font-semibold tracking-wider text-[#444840] uppercase">
            Ventas en Efectivo
          </p>
          <p className="mt-2 font-heritage text-2xl font-semibold text-[#1b1c18] tabular-nums">
            {formatCurrency(summary.totalEfectivo)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-5 elevation-card">
          <p className="text-xs font-semibold tracking-wider text-[#444840] uppercase">
            Cobros con Tarjeta
          </p>
          <p className="mt-2 font-heritage text-2xl font-semibold text-[#1b1c18] tabular-nums">
            {formatCurrency(summary.totalTarjeta)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-5 elevation-card">
          <p className="text-xs font-semibold tracking-wider text-[#444840] uppercase">
            Transferencias
          </p>
          <p className="mt-2 font-heritage text-2xl font-semibold text-[#1b1c18] tabular-nums">
            {formatCurrency(summary.totalTransf)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-5 elevation-card">
          <p className="text-xs font-semibold tracking-wider text-[#444840] uppercase">
            Diferencia Acumulada
          </p>
          <p
            className={`mt-2 font-heritage text-2xl font-semibold tabular-nums ${
              Math.abs(summary.netaDiferencia) < 0.01
                ? 'text-[#476c46]'
                : 'text-[#a83b2e]'
            }`}
          >
            {formatCurrency(summary.netaDiferencia)}
          </p>
        </div>
      </div>

      {/* Tabla de Cierres */}
      <div className="overflow-hidden rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] elevation-card">
        {isLoading ? (
          <div className="h-[220px] animate-pulse bg-[#fcfbf7]" />
        ) : sortedClosures.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#444840]">
            {isSheetsLive
              ? 'Aún no hay cierres de caja registrados en Google Sheets.'
              : 'Aún no hay cierres de caja registrados. Usa el botón Registrar Cierre de Caja para agregar el primero.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b-[1.5px] border-[#e4dec3] bg-[#f0eee7] text-xs font-semibold tracking-wider text-[#444840] uppercase">
                  <th className="px-5 py-3">Fecha y Turno</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Efectivo</th>
                  <th className="px-4 py-3 text-right">Tarjeta</th>
                  <th className="px-4 py-3 text-right">Gastos Caja</th>
                  <th className="px-4 py-3 text-right">Contado</th>
                  <th className="px-4 py-3 text-right">Diferencia</th>
                  <th className="px-4 py-3">Responsable</th>
                  <th className="px-5 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4dec3]/70">
                {sortedClosures.map((c) => (
                  <tr
                    key={`${c.id}-${c.rowNumber}`}
                    className="transition-colors hover:bg-[#f4efe6]"
                  >
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="font-semibold text-[#1b1c18] tabular-nums">
                        {formatShortDate(c.fecha)}
                      </div>
                      <div className="text-xs text-[#74786f]">
                        Turno {c.turno}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {c.estado === 'Cuadrado' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#476c46]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Cuadrado
                        </span>
                      )}
                      {c.estado === 'Con Diferencia' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#a83b2e]">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Con Diferencia
                        </span>
                      )}
                      {c.estado !== 'Cuadrado' &&
                        c.estado !== 'Con Diferencia' && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#c8832b]">
                            <Clock className="h-3.5 w-3.5" />
                            {c.estado}
                          </span>
                        )}
                    </td>
                    <td className="px-4 py-3.5 text-right text-[#1b1c18] tabular-nums">
                      {formatCurrency(c.ventasEfectivo)}
                    </td>
                    <td className="px-4 py-3.5 text-right text-[#1b1c18] tabular-nums">
                      {formatCurrency(c.ventasTarjeta)}
                    </td>
                    <td className="px-4 py-3.5 text-right text-[#444840] tabular-nums">
                      {formatCurrency(c.gastosCaja)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-[#1b1c18] tabular-nums">
                      {formatCurrency(c.efectivoContado)}
                    </td>
                    <td
                      className={`px-4 py-3.5 text-right font-semibold tabular-nums ${
                        Math.abs(c.diferencia) < 0.01
                          ? 'text-[#476c46]'
                          : 'text-[#a83b2e]'
                      }`}
                    >
                      {formatCurrency(c.diferencia)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#444840]">
                      {c.responsable || '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#444840] hover:bg-[#e4e2dc] hover:text-[#1b1c18]"
                          aria-label={`Editar cierre ${c.id}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(c)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#a83b2e] hover:bg-[#ffdad6]"
                          aria-label={`Eliminar cierre ${c.id}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Cierre de Caja */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1b1c18]/45 px-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#e4dec3] bg-[#fcfbf7] p-6 elevation-dialog">
            <div className="flex items-center justify-between">
              <h2 className="font-heritage text-xl font-semibold text-[#1b1c18]">
                {editing ? 'Editar Cierre de Caja' : 'Registrar Cierre de Caja'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#444840] hover:bg-[#f0eee7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Fecha
                  </label>
                  <input
                    type="date"
                    required
                    value={fecha}
                    onChange={(e) => setFecha(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm outline-none focus:border-[#334529]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Turno
                  </label>
                  <select
                    value={turno}
                    onChange={(e) => setTurno(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm outline-none focus:border-[#334529]"
                  >
                    {SHIFTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Ventas Efectivo
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={efectivo}
                    onChange={(e) => setEfectivo(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3 py-2.5 text-sm tabular-nums outline-none focus:border-[#334529]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Ventas Tarjeta
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={tarjeta}
                    onChange={(e) => setTarjeta(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3 py-2.5 text-sm tabular-nums outline-none focus:border-[#334529]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Transferencias
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={transferencia}
                    onChange={(e) => setTransferencia(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3 py-2.5 text-sm tabular-nums outline-none focus:border-[#334529]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Gastos de Caja Chica
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={gastos}
                    onChange={(e) => setGastos(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm tabular-nums outline-none focus:border-[#334529]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Efectivo Contado Físico
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={contado}
                    onChange={(e) => setContado(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm tabular-nums outline-none focus:border-[#334529]"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[#e4dec3] bg-[#f6f4ed] px-4 py-3 text-xs">
                <div className="flex justify-between text-[#444840]">
                  <span>Efectivo esperado (Ventas - Gastos)</span>
                  <span className="font-semibold text-[#1b1c18] tabular-nums">
                    {formatCurrency(expectedCash)}
                  </span>
                </div>
                <div className="mt-1 flex justify-between text-[#444840]">
                  <span>Diferencia calculada</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      Math.abs(computedDiff) < 0.01
                        ? 'text-[#476c46]'
                        : 'text-[#a83b2e]'
                    }`}
                  >
                    {formatCurrency(computedDiff)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Responsable
                  </label>
                  <input
                    type="text"
                    required
                    value={responsable}
                    onChange={(e) => setResponsable(e.target.value)}
                    placeholder="Nombre del encargado"
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm outline-none focus:border-[#334529]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Estado
                  </label>
                  <select
                    value={estado}
                    onChange={(e) => setEstado(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm outline-none focus:border-[#334529]"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] rounded-lg border border-[#4a5d3f] px-5 py-2 text-sm font-semibold text-[#334529]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-lg bg-[#d97736] px-5 py-2 text-sm font-semibold text-white hover:bg-[#b85f25]"
                >
                  Continuar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
