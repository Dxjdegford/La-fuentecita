import { useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  DailySaleEntry,
  PendingWriteConfirmation,
  TimeRangeFilter,
} from '../types/operations';
import {
  CategoryBreakdownChart,
  CategoryBreakdownItem,
  DailyChartPoint,
  RevenueTrendChart,
} from './Charts';
import {
  formatCurrency,
  formatNumber,
  formatShortDate,
} from '../utils/formatters';

interface OverviewViewProps {
  sales: DailySaleEntry[];
  isLoading: boolean;
  isSheetsLive?: boolean;
  onAddSale: (
    entry: Omit<DailySaleEntry, 'rowNumber'>
  ) => Promise<void>;
  onUpdateSale: (entry: DailySaleEntry) => Promise<void>;
  onDeleteSale: (entry: DailySaleEntry) => Promise<void>;
  requestConfirmation: (conf: PendingWriteConfirmation) => void;
}

const CATEGORIES = [
  'Platos de Fondo',
  'Panadería y Postres',
  'Bebidas',
  'Entradas',
  'Para Llevar',
];

const CHANNELS = ['Salón', 'Mostrador', 'Para Llevar', 'Eventos'];

export function OverviewView({
  sales,
  isLoading,
  isSheetsLive = false,
  onAddSale,
  onUpdateSale,
  onDeleteSale,
  requestConfirmation,
}: OverviewViewProps) {
  const [rangeFilter, setRangeFilter] = useState<TimeRangeFilter>('30d');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<DailySaleEntry | null>(null);

  const [formFecha, setFormFecha] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [formCategoria, setFormCategoria] = useState(CATEGORIES[0]);
  const [formOrdenes, setFormOrdenes] = useState('25');
  const [formIngresos, setFormIngresos] = useState('6800');
  const [formCosto, setFormCosto] = useState('2100');
  const [formCanal, setFormCanal] = useState(CHANNELS[0]);
  const [formNotas, setFormNotas] = useState('');

  const filteredSales = useMemo(() => {
    if (rangeFilter === 'all') return sales;
    const days = rangeFilter === '7d' ? 7 : 30;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    const cutoffStr = cutoff.toISOString().slice(0, 10);
    return sales.filter((s) => !s.fecha || s.fecha >= cutoffStr);
  }, [sales, rangeFilter]);

  const metrics = useMemo(() => {
    const totalIngresos = filteredSales.reduce((acc, s) => acc + s.ingresos, 0);
    const totalOrdenes = filteredSales.reduce((acc, s) => acc + s.ordenes, 0);
    const totalCosto = filteredSales.reduce((acc, s) => acc + s.costoInsumos, 0);
    const ticketPromedio = totalOrdenes > 0 ? totalIngresos / totalOrdenes : 0;
    const costoPct = totalIngresos > 0 ? (totalCosto / totalIngresos) * 100 : 0;
    const margenBruto = totalIngresos - totalCosto;

    return {
      totalIngresos,
      totalOrdenes,
      ticketPromedio,
      costoPct,
      margenBruto,
    };
  }, [filteredSales]);

  const dailyPoints: DailyChartPoint[] = useMemo(() => {
    const map = new Map<string, DailyChartPoint>();
    filteredSales.forEach((s) => {
      const key = s.fecha || 'Sin fecha';
      const existing = map.get(key) || {
        fecha: key,
        ingresos: 0,
        costoInsumos: 0,
        ordenes: 0,
      };
      existing.ingresos += s.ingresos;
      existing.costoInsumos += s.costoInsumos;
      existing.ordenes += s.ordenes;
      map.set(key, existing);
    });
    return Array.from(map.values()).sort((a, b) =>
      a.fecha.localeCompare(b.fecha)
    );
  }, [filteredSales]);

  const categoryBreakdown: CategoryBreakdownItem[] = useMemo(() => {
    const map = new Map<string, { ingresos: number; ordenes: number }>();
    filteredSales.forEach((s) => {
      const key = s.categoria || 'General';
      const existing = map.get(key) || { ingresos: 0, ordenes: 0 };
      existing.ingresos += s.ingresos;
      existing.ordenes += s.ordenes;
      map.set(key, existing);
    });
    const total = Array.from(map.values()).reduce(
      (acc, item) => acc + item.ingresos,
      0
    );
    return Array.from(map.entries())
      .map(([categoria, data]) => ({
        categoria,
        ingresos: data.ingresos,
        ordenes: data.ordenes,
        percentage: total > 0 ? (data.ingresos / total) * 100 : 0,
      }))
      .sort((a, b) => b.ingresos - a.ingresos);
  }, [filteredSales]);

  const sortedTableRows = useMemo(
    () => [...filteredSales].sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [filteredSales]
  );

  const openCreateModal = () => {
    setEditingEntry(null);
    setFormFecha(new Date().toISOString().slice(0, 10));
    setFormCategoria(CATEGORIES[0]);
    setFormOrdenes('25');
    setFormIngresos('6800');
    setFormCosto('2100');
    setFormCanal(CHANNELS[0]);
    setFormNotas('');
    setModalOpen(true);
  };

  const openEditModal = (entry: DailySaleEntry) => {
    setEditingEntry(entry);
    setFormFecha(entry.fecha || new Date().toISOString().slice(0, 10));
    setFormCategoria(entry.categoria);
    setFormOrdenes(String(entry.ordenes));
    setFormIngresos(String(entry.ingresos));
    setFormCosto(String(entry.costoInsumos));
    setFormCanal(entry.canal || CHANNELS[0]);
    setFormNotas(entry.notas || '');
    setModalOpen(true);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const ordenesNum = Math.max(0, Number(formOrdenes) || 0);
    const ingresosNum = Math.max(0, Number(formIngresos) || 0);
    const costoNum = Math.max(0, Number(formCosto) || 0);
    const generatedId =
      editingEntry?.id || `V-${Math.floor(100 + Math.random() * 900)}`;

    setModalOpen(false);

    if (editingEntry) {
      const updated: DailySaleEntry = {
        ...editingEntry,
        fecha: formFecha,
        categoria: formCategoria,
        ordenes: ordenesNum,
        ingresos: ingresosNum,
        costoInsumos: costoNum,
        canal: formCanal,
        notas: formNotas.trim(),
      };
      requestConfirmation({
        title: 'Confirmar actualización de venta',
        description: isSheetsLive
          ? 'Se actualizará este registro directamente en tu hoja de cálculo de Google.'
          : 'Se actualizará este registro de venta en la base operativa de la app.',
        targetTab: 'Ventas_Diarias',
        confirmLabel: 'Guardar cambios',
        details: [
          { label: 'ID / Fila', value: `${updated.id} (Fila ${updated.rowNumber})` },
          { label: 'Fecha y Categoría', value: `${updated.fecha} · ${updated.categoria}` },
          { label: 'Órdenes', value: formatNumber(updated.ordenes) },
          { label: 'Ingresos', value: formatCurrency(updated.ingresos) },
          { label: 'Costo de Insumos', value: formatCurrency(updated.costoInsumos) },
        ],
        onConfirm: () => onUpdateSale(updated),
      });
    } else {
      const newEntry: Omit<DailySaleEntry, 'rowNumber'> = {
        id: generatedId,
        fecha: formFecha,
        categoria: formCategoria,
        ordenes: ordenesNum,
        ingresos: ingresosNum,
        costoInsumos: costoNum,
        canal: formCanal,
        notas: formNotas.trim(),
      };
      requestConfirmation({
        title: 'Confirmar nuevo registro de venta',
        description: isSheetsLive
          ? 'Se añadirá una nueva fila al historial de ventas en Google Sheets.'
          : 'Se guardará este nuevo registro de venta en la base operativa de la app.',
        targetTab: 'Ventas_Diarias',
        confirmLabel: isSheetsLive ? 'Agregar a Google Sheets' : 'Guardar venta',
        details: [
          { label: 'Fecha', value: formatShortDate(newEntry.fecha) },
          { label: 'Categoría · Canal', value: `${newEntry.categoria} · ${newEntry.canal}` },
          { label: 'Órdenes', value: formatNumber(newEntry.ordenes) },
          { label: 'Ingresos', value: formatCurrency(newEntry.ingresos) },
          { label: 'Costo de Insumos', value: formatCurrency(newEntry.costoInsumos) },
        ],
        onConfirm: () => onAddSale(newEntry),
      });
    }
  };

  const handleRequestDelete = (entry: DailySaleEntry) => {
    requestConfirmation({
      title: '¿Eliminar registro de venta?',
      description: isSheetsLive
        ? 'Esta acción eliminará permanentemente la fila seleccionada de tu hoja de Google Sheets.'
        : 'Esta acción eliminará permanentemente este registro de venta de la app.',
      targetTab: 'Ventas_Diarias',
      confirmLabel: 'Eliminar registro',
      isDestructive: true,
      details: [
        { label: 'Registro', value: `${entry.id} · Fila ${entry.rowNumber}` },
        { label: 'Fecha', value: formatShortDate(entry.fecha) },
        { label: 'Categoría', value: entry.categoria },
        { label: 'Ingresos', value: formatCurrency(entry.ingresos) },
      ],
      onConfirm: () => onDeleteSale(entry),
    });
  };

  return (
    <div className="space-y-6">
      {/* Encabezado y controles del periodo */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heritage text-2xl font-semibold text-[#1b1c18] sm:text-3xl">
            Resumen Operativo y Ventas
          </h1>
          <p className="mt-1 text-sm text-[#444840]">
            {isSheetsLive
              ? 'Métricas y gráficas alimentadas directamente desde la pestaña Ventas_Diarias.'
              : 'Métricas y gráficas calculadas con los registros de Ventas_Diarias guardados en la app.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className="inline-flex items-center rounded-lg bg-[#f0eee7] p-1"
            role="group"
            aria-label="Filtrar rango de fechas"
          >
            {(
              [
                { id: '7d', label: '7 días' },
                { id: '30d', label: '30 días' },
                { id: 'all', label: 'Todo' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRangeFilter(opt.id)}
                className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  rangeFilter === opt.id
                    ? 'bg-[#fcfbf7] text-[#1b1c18] shadow-sm'
                    : 'text-[#444840] hover:text-[#1b1c18]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#334529] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#27361f] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Registrar Venta
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-[118px] animate-pulse rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-6"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-5 elevation-card">
            <p className="text-xs font-semibold tracking-wider text-[#444840] uppercase">
              Ingresos del Periodo
            </p>
            <p className="mt-2 font-heritage text-3xl font-semibold text-[#1b1c18] tabular-nums">
              {formatCurrency(metrics.totalIngresos)}
            </p>
            <p className="mt-1.5 text-xs text-[#476c46] tabular-nums">
              Margen bruto: {formatCurrency(metrics.margenBruto)}
            </p>
          </div>

          <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-5 elevation-card">
            <p className="text-xs font-semibold tracking-wider text-[#444840] uppercase">
              Órdenes Atendidas
            </p>
            <p className="mt-2 font-heritage text-3xl font-semibold text-[#1b1c18] tabular-nums">
              {formatNumber(metrics.totalOrdenes)}
            </p>
            <p className="mt-1.5 text-xs text-[#444840] tabular-nums">
              {filteredSales.length} registros en el periodo
            </p>
          </div>

          <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-5 elevation-card">
            <p className="text-xs font-semibold tracking-wider text-[#444840] uppercase">
              Ticket Promedio
            </p>
            <p className="mt-2 font-heritage text-3xl font-semibold text-[#1b1c18] tabular-nums">
              {formatCurrency(metrics.ticketPromedio)}
            </p>
            <p className="mt-1.5 text-xs text-[#444840]">
              Promedio por comanda registrada
            </p>
          </div>

          <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-5 elevation-card">
            <p className="text-xs font-semibold tracking-wider text-[#444840] uppercase">
              Costo de Insumos
            </p>
            <p className="mt-2 font-heritage text-3xl font-semibold text-[#1b1c18] tabular-nums">
              {metrics.costoPct.toFixed(1)}%
            </p>
            <p
              className={`mt-1.5 text-xs font-medium ${
                metrics.costoPct > 35 ? 'text-[#c8832b]' : 'text-[#476c46]'
              }`}
            >
              {metrics.costoPct > 35
                ? 'Por encima de meta (35%)'
                : 'Dentro de rango objetivo'}
            </p>
          </div>
        </div>
      )}

      {/* Gráficas */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-6 elevation-card lg:col-span-8">
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <h2 className="font-heritage text-xl font-semibold text-[#1b1c18]">
              Tendencia de Ingresos y Costo Diario
            </h2>
            <span className="text-xs text-[#444840] tabular-nums">
              {dailyPoints.length} días con actividad
            </span>
          </div>
          <RevenueTrendChart points={dailyPoints} />
        </div>

        <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-6 elevation-card lg:col-span-4">
          <div className="mb-4">
            <h2 className="font-heritage text-xl font-semibold text-[#1b1c18]">
              Ventas por Categoría
            </h2>
            <p className="mt-0.5 text-xs text-[#444840]">
              Participación sobre el ingreso total
            </p>
          </div>
          <CategoryBreakdownChart items={categoryBreakdown} />
        </div>
      </div>

      {/* Tabla de Movimientos de Ventas */}
      <div className="overflow-hidden rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] elevation-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e4dec3] px-6 py-4">
          <div>
            <h2 className="font-heritage text-xl font-semibold text-[#1b1c18]">
              Historial de Ventas Diarias
            </h2>
            <p className="text-xs text-[#444840]">
              {isSheetsLive
                ? 'Edita registros desde el celular en Google Sheets o directamente aquí.'
                : 'Registra y actualiza tus ventas diarias directamente aquí o sincroniza con Google Sheets cuando lo desees.'}
            </p>
          </div>
          <span className="text-xs font-semibold text-[#444840] tabular-nums">
            {sortedTableRows.length} filas
          </span>
        </div>

        {sortedTableRows.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-[#1b1c18]">
              Aún no hay ventas registradas en este periodo.
            </p>
            <p className="mt-1 text-xs text-[#444840]">
              {isSheetsLive
                ? 'Registra una venta nueva o agrégala en la pestaña Ventas_Diarias de tu hoja.'
                : 'Registra tu primera venta diaria con el botón de abajo.'}
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#334529] px-4 py-2 text-xs font-semibold text-white hover:bg-[#27361f]"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar primera venta
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b-[1.5px] border-[#e4dec3] bg-[#f0eee7] text-xs font-semibold tracking-wider text-[#444840] uppercase">
                  <th className="px-5 py-3">Fecha</th>
                  <th className="px-4 py-3">Categoría y Canal</th>
                  <th className="px-4 py-3 text-right">Órdenes</th>
                  <th className="px-4 py-3 text-right">Ingresos</th>
                  <th className="px-4 py-3 text-right">Costo Insumos</th>
                  <th className="px-4 py-3">Notas</th>
                  <th className="px-5 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4dec3]/70">
                {sortedTableRows.map((row) => (
                  <tr
                    key={`${row.id}-${row.rowNumber}`}
                    className="transition-colors hover:bg-[#f4efe6]"
                  >
                    <td className="px-5 py-3.5 font-medium text-[#1b1c18] tabular-nums whitespace-nowrap">
                      {formatShortDate(row.fecha)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-semibold text-[#1b1c18]">
                        {row.categoria}
                      </span>
                      <span className="ml-2 text-xs text-[#74786f]">
                        · {row.canal}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right text-[#1b1c18] tabular-nums">
                      {formatNumber(row.ordenes)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-[#1b1c18] tabular-nums">
                      {formatCurrency(row.ingresos)}
                    </td>
                    <td className="px-4 py-3.5 text-right text-[#444840] tabular-nums">
                      {formatCurrency(row.costoInsumos)}
                    </td>
                    <td className="max-w-[200px] truncate px-4 py-3.5 text-xs text-[#444840]">
                      {row.notas || '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(row)}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#444840] transition-colors hover:bg-[#e4e2dc] hover:text-[#1b1c18]"
                          title="Editar venta"
                          aria-label={`Editar venta ${row.id}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestDelete(row)}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#a83b2e] transition-colors hover:bg-[#ffdad6]"
                          title="Eliminar venta"
                          aria-label={`Eliminar venta ${row.id}`}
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

      {/* Modal Crear / Editar Venta */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1b1c18]/45 px-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sale-form-title"
        >
          <div className="w-full max-w-lg rounded-3xl border border-[#e4dec3] bg-[#fcfbf7] p-6 elevation-dialog">
            <div className="flex items-center justify-between gap-3">
              <h2
                id="sale-form-title"
                className="font-heritage text-xl font-semibold text-[#1b1c18]"
              >
                {editingEntry ? 'Editar Registro de Venta' : 'Registrar Venta Diaria'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#444840] hover:bg-[#f0eee7]"
                aria-label="Cerrar formulario"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Fecha
                  </label>
                  <input
                    type="date"
                    required
                    value={formFecha}
                    onChange={(e) => setFormFecha(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm text-[#1b1c18] outline-none focus:border-[#334529] focus:ring-2 focus:ring-[#334529]/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Canal de Venta
                  </label>
                  <select
                    value={formCanal}
                    onChange={(e) => setFormCanal(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm text-[#1b1c18] outline-none focus:border-[#334529] focus:ring-2 focus:ring-[#334529]/15"
                  >
                    {CHANNELS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Categoría
                  </label>
                  <select
                    value={formCategoria}
                    onChange={(e) => setFormCategoria(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm text-[#1b1c18] outline-none focus:border-[#334529] focus:ring-2 focus:ring-[#334529]/15"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Número de Órdenes
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={formOrdenes}
                    onChange={(e) => setFormOrdenes(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm text-[#1b1c18] tabular-nums outline-none focus:border-[#334529] focus:ring-2 focus:ring-[#334529]/15"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Ingresos Totales (MXN)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={formIngresos}
                    onChange={(e) => setFormIngresos(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm text-[#1b1c18] tabular-nums outline-none focus:border-[#334529] focus:ring-2 focus:ring-[#334529]/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Costo de Insumos (MXN)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={formCosto}
                    onChange={(e) => setFormCosto(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm text-[#1b1c18] tabular-nums outline-none focus:border-[#334529] focus:ring-2 focus:ring-[#334529]/15"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1b1c18]">
                  Notas del Turno (Opcional)
                </label>
                <input
                  type="text"
                  value={formNotas}
                  onChange={(e) => setFormNotas(e.target.value)}
                  placeholder="Ej. Evento especial o promoción del día"
                  className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm text-[#1b1c18] outline-none focus:border-[#334529] focus:ring-2 focus:ring-[#334529]/15"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] rounded-lg border border-[#4a5d3f] px-5 py-2 text-sm font-semibold text-[#334529] hover:bg-[#334529]/8"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-lg bg-[#334529] px-5 py-2 text-sm font-semibold text-white hover:bg-[#27361f]"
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
