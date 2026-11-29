import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Minus,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  InventoryItem,
  PendingWriteConfirmation,
  RecipeCostItem,
} from '../types/operations';
import {
  formatCurrency,
  formatNumber,
  formatShortDate,
} from '../utils/formatters';

interface InventoryRecipesViewProps {
  inventory: InventoryItem[];
  recipes: RecipeCostItem[];
  isLoading: boolean;
  isSheetsLive?: boolean;
  onAddInventory: (item: Omit<InventoryItem, 'rowNumber'>) => Promise<void>;
  onUpdateInventory: (item: InventoryItem) => Promise<void>;
  onDeleteInventory: (item: InventoryItem) => Promise<void>;
  onAddRecipe: (recipe: Omit<RecipeCostItem, 'rowNumber'>) => Promise<void>;
  onUpdateRecipe: (recipe: RecipeCostItem) => Promise<void>;
  onDeleteRecipe: (recipe: RecipeCostItem) => Promise<void>;
  requestConfirmation: (conf: PendingWriteConfirmation) => void;
}

type SubTab = 'inventario' | 'recetas';
type StockFilter = 'todos' | 'optimo' | 'bajo' | 'agotado';

function getStockState(item: InventoryItem): 'optimo' | 'bajo' | 'agotado' {
  if (item.stockActual <= 0) return 'agotado';
  if (item.stockActual <= item.stockMinimo) return 'bajo';
  return 'optimo';
}

export function InventoryRecipesView({
  inventory,
  recipes,
  isLoading,
  isSheetsLive = false,
  onAddInventory,
  onUpdateInventory,
  onDeleteInventory,
  onAddRecipe,
  onUpdateRecipe,
  onDeleteRecipe,
  requestConfirmation,
}: InventoryRecipesViewProps) {
  const [subTab, setSubTab] = useState<SubTab>('inventario');
  const [searchQuery, setSearchQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<StockFilter>('todos');

  // Inventory modal state
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [editingInv, setEditingInv] = useState<InventoryItem | null>(null);
  const [invName, setInvName] = useState('');
  const [invCat, setInvCat] = useState('Cárnicos');
  const [invStock, setInvStock] = useState('10');
  const [invUnit, setInvUnit] = useState('kg');
  const [invMin, setInvMin] = useState('5');
  const [invCost, setInvCost] = useState('120');
  const [invSupplier, setInvSupplier] = useState('');

  // Recipe modal state
  const [recModalOpen, setRecModalOpen] = useState(false);
  const [editingRec, setEditingRec] = useState<RecipeCostItem | null>(null);
  const [recName, setRecName] = useState('');
  const [recCat, setRecCat] = useState('Platos de Fondo');
  const [recPortions, setRecPortions] = useState('12');
  const [recBatchCost, setRecBatchCost] = useState('600');
  const [recSalePrice, setRecSalePrice] = useState('185');
  const [recIngredients, setRecIngredients] = useState('');

  const inventoryMetrics = useMemo(() => {
    const totalValue = inventory.reduce(
      (acc, i) => acc + i.stockActual * i.costoUnitario,
      0
    );
    const lowCount = inventory.filter(
      (i) => getStockState(i) === 'bajo'
    ).length;
    const outCount = inventory.filter(
      (i) => getStockState(i) === 'agotado'
    ).length;
    return { totalValue, lowCount, outCount };
  }, [inventory]);

  const filteredInventory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inventory.filter((item) => {
      const state = getStockState(item);
      if (stockFilter !== 'todos' && state !== stockFilter) return false;
      if (!q) return true;
      return (
        item.insumo.toLowerCase().includes(q) ||
        item.categoria.toLowerCase().includes(q) ||
        item.proveedor.toLowerCase().includes(q)
      );
    });
  }, [inventory, searchQuery, stockFilter]);

  const filteredRecipes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return recipes;
    return recipes.filter(
      (r) =>
        r.platillo.toLowerCase().includes(q) ||
        r.categoria.toLowerCase().includes(q) ||
        r.ingredientesClave.toLowerCase().includes(q)
    );
  }, [recipes, searchQuery]);

  const openCreateInventory = () => {
    setEditingInv(null);
    setInvName('');
    setInvCat('Cárnicos');
    setInvStock('15');
    setInvUnit('kg');
    setInvMin('8');
    setInvCost('140');
    setInvSupplier('');
    setInvModalOpen(true);
  };

  const openEditInventory = (item: InventoryItem) => {
    setEditingInv(item);
    setInvName(item.insumo);
    setInvCat(item.categoria);
    setInvStock(String(item.stockActual));
    setInvUnit(item.unidad);
    setInvMin(String(item.stockMinimo));
    setInvCost(String(item.costoUnitario));
    setInvSupplier(item.proveedor);
    setInvModalOpen(true);
  };

  const handleQuickAdjust = (item: InventoryItem, delta: number) => {
    const newStock = Math.max(0, Number((item.stockActual + delta).toFixed(2)));
    const today = new Date().toISOString().slice(0, 10);
    const updated: InventoryItem = {
      ...item,
      stockActual: newStock,
      ultimaActualizacion: today,
    };

    requestConfirmation({
      title: 'Confirmar ajuste de inventario',
      description: isSheetsLive
        ? 'Se actualizará la existencia del insumo en tu hoja de cálculo.'
        : 'Se actualizará la existencia del insumo en la base operativa de la app.',
      targetTab: 'Inventario',
      confirmLabel: 'Actualizar existencia',
      details: [
        { label: 'Insumo', value: item.insumo },
        {
          label: 'Existencia anterior',
          value: `${formatNumber(item.stockActual, 1)} ${item.unidad}`,
        },
        {
          label: 'Nueva existencia',
          value: `${formatNumber(newStock, 1)} ${item.unidad}`,
        },
      ],
      onConfirm: () => onUpdateInventory(updated),
    });
  };

  const handleInventorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const today = new Date().toISOString().slice(0, 10);
    const stockNum = Math.max(0, Number(invStock) || 0);
    const minNum = Math.max(0, Number(invMin) || 0);
    const costNum = Math.max(0, Number(invCost) || 0);

    setInvModalOpen(false);

    if (editingInv) {
      const updated: InventoryItem = {
        ...editingInv,
        insumo: invName.trim(),
        categoria: invCat,
        stockActual: stockNum,
        unidad: invUnit.trim() || 'kg',
        stockMinimo: minNum,
        costoUnitario: costNum,
        proveedor: invSupplier.trim(),
        ultimaActualizacion: today,
      };
      requestConfirmation({
        title: 'Confirmar edición de insumo',
        description: isSheetsLive
          ? 'Se sobrescribirán los datos de este insumo en Google Sheets.'
          : 'Se actualizarán los datos de este insumo en la base de la app.',
        targetTab: 'Inventario',
        confirmLabel: 'Guardar cambios',
        details: [
          { label: 'Insumo', value: updated.insumo },
          {
            label: 'Stock Actual',
            value: `${formatNumber(updated.stockActual, 1)} ${updated.unidad}`,
          },
          { label: 'Costo Unitario', value: formatCurrency(updated.costoUnitario) },
          { label: 'Proveedor', value: updated.proveedor || '—' },
        ],
        onConfirm: () => onUpdateInventory(updated),
      });
    } else {
      const created: Omit<InventoryItem, 'rowNumber'> = {
        id: `INV-${Math.floor(10 + Math.random() * 89)}`,
        insumo: invName.trim(),
        categoria: invCat,
        stockActual: stockNum,
        unidad: invUnit.trim() || 'kg',
        stockMinimo: minNum,
        costoUnitario: costNum,
        proveedor: invSupplier.trim(),
        ultimaActualizacion: today,
      };
      requestConfirmation({
        title: 'Confirmar alta de insumo',
        description: isSheetsLive
          ? 'Se añadirá este nuevo insumo a la pestaña Inventario de Google Sheets.'
          : 'Se guardará este nuevo insumo en el inventario de la app.',
        targetTab: 'Inventario',
        confirmLabel: 'Agregar insumo',
        details: [
          { label: 'Insumo', value: `${created.insumo} · ${created.categoria}` },
          {
            label: 'Stock Inicial',
            value: `${formatNumber(created.stockActual, 1)} ${created.unidad}`,
          },
          { label: 'Costo Unitario', value: formatCurrency(created.costoUnitario) },
        ],
        onConfirm: () => onAddInventory(created),
      });
    }
  };

  const handleDeleteInventoryClick = (item: InventoryItem) => {
    requestConfirmation({
      title: '¿Eliminar insumo del inventario?',
      description: isSheetsLive
        ? 'Se eliminará la fila del insumo seleccionado en Google Sheets.'
        : 'Se eliminará este insumo del inventario guardado en la app.',
      targetTab: 'Inventario',
      confirmLabel: 'Eliminar insumo',
      isDestructive: true,
      details: [
        { label: 'Insumo', value: item.insumo },
        { label: 'Registro', value: `${item.id} · Fila ${item.rowNumber}` },
        {
          label: 'Stock actual',
          value: `${formatNumber(item.stockActual, 1)} ${item.unidad}`,
        },
      ],
      onConfirm: () => onDeleteInventory(item),
    });
  };

  const openCreateRecipe = () => {
    setEditingRec(null);
    setRecName('');
    setRecCat('Platos de Fondo');
    setRecPortions('15');
    setRecBatchCost('750');
    setRecSalePrice('195');
    setRecIngredients('');
    setRecModalOpen(true);
  };

  const openEditRecipe = (recipe: RecipeCostItem) => {
    setEditingRec(recipe);
    setRecName(recipe.platillo);
    setRecCat(recipe.categoria);
    setRecPortions(String(recipe.porcionesLote));
    setRecBatchCost(String(recipe.costoLote));
    setRecSalePrice(String(recipe.precioVenta));
    setRecIngredients(recipe.ingredientesClave);
    setRecModalOpen(true);
  };

  const handleRecipeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const portions = Math.max(1, Number(recPortions) || 1);
    const batchCost = Math.max(0, Number(recBatchCost) || 0);
    const unitCost = Number((batchCost / portions).toFixed(2));
    const salePrice = Math.max(0, Number(recSalePrice) || 0);

    setRecModalOpen(false);

    if (editingRec) {
      const updated: RecipeCostItem = {
        ...editingRec,
        platillo: recName.trim(),
        categoria: recCat,
        porcionesLote: portions,
        costoLote: batchCost,
        costoPorcion: unitCost,
        precioVenta: salePrice,
        ingredientesClave: recIngredients.trim(),
      };
      requestConfirmation({
        title: 'Confirmar actualización de receta',
        description: isSheetsLive
          ? 'Se actualizarán los costos y rendimientos de este platillo en Google Sheets.'
          : 'Se actualizarán los costos y rendimientos de este platillo en la app.',
        targetTab: 'Recetas_Costos',
        confirmLabel: 'Guardar receta',
        details: [
          { label: 'Platillo', value: updated.platillo },
          { label: 'Rendimiento', value: `${updated.porcionesLote} porciones por lote` },
          { label: 'Costo por porción', value: formatCurrency(updated.costoPorcion) },
          { label: 'Precio de venta', value: formatCurrency(updated.precioVenta) },
        ],
        onConfirm: () => onUpdateRecipe(updated),
      });
    } else {
      const created: Omit<RecipeCostItem, 'rowNumber'> = {
        id: `REC-${Math.floor(10 + Math.random() * 89)}`,
        platillo: recName.trim(),
        categoria: recCat,
        porcionesLote: portions,
        costoLote: batchCost,
        costoPorcion: unitCost,
        precioVenta: salePrice,
        ingredientesClave: recIngredients.trim(),
      };
      requestConfirmation({
        title: 'Confirmar nueva receta',
        description: isSheetsLive
          ? 'Se registrará esta ficha de costo y rendimiento en la pestaña Recetas_Costos de Google Sheets.'
          : 'Se guardará esta ficha de costo y rendimiento en la base de la app.',
        targetTab: 'Recetas_Costos',
        confirmLabel: 'Agregar receta',
        details: [
          { label: 'Platillo', value: created.platillo },
          { label: 'Costo por lote', value: formatCurrency(created.costoLote) },
          { label: 'Costo por porción', value: formatCurrency(created.costoPorcion) },
          { label: 'Precio de venta', value: formatCurrency(created.precioVenta) },
        ],
        onConfirm: () => onAddRecipe(created),
      });
    }
  };

  const handleDeleteRecipeClick = (recipe: RecipeCostItem) => {
    requestConfirmation({
      title: '¿Eliminar receta?',
      description: isSheetsLive
        ? 'Se eliminará esta ficha de receta de la pestaña Recetas_Costos en Google Sheets.'
        : 'Se eliminará esta ficha de receta de la base de la app.',
      targetTab: 'Recetas_Costos',
      confirmLabel: 'Eliminar receta',
      isDestructive: true,
      details: [
        { label: 'Platillo', value: recipe.platillo },
        { label: 'Registro', value: `${recipe.id} · Fila ${recipe.rowNumber}` },
        { label: 'Precio de venta', value: formatCurrency(recipe.precioVenta) },
      ],
      onConfirm: () => onDeleteRecipe(recipe),
    });
  };

  return (
    <div className="space-y-6">
      {/* Encabezado y selector de sub-pestaña */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heritage text-2xl font-semibold text-[#1b1c18] sm:text-3xl">
            Inventario, Recetas y Costos
          </h1>
          <p className="mt-1 text-sm text-[#444840]">
            Controla existencias de despensa y analiza el margen por lote de producción.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center rounded-lg bg-[#f0eee7] p-1">
            <button
              type="button"
              onClick={() => setSubTab('inventario')}
              className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                subTab === 'inventario'
                  ? 'bg-[#fcfbf7] text-[#1b1c18] shadow-sm'
                  : 'text-[#444840] hover:text-[#1b1c18]'
              }`}
            >
              Inventario ({inventory.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('recetas')}
              className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                subTab === 'recetas'
                  ? 'bg-[#fcfbf7] text-[#1b1c18] shadow-sm'
                  : 'text-[#444840] hover:text-[#1b1c18]'
              }`}
            >
              Recetas y Rendimiento ({recipes.length})
            </button>
          </div>

          <button
            type="button"
            onClick={
              subTab === 'inventario' ? openCreateInventory : openCreateRecipe
            }
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#334529] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#27361f] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            {subTab === 'inventario' ? 'Nuevo Insumo' : 'Nueva Receta'}
          </button>
        </div>
      </div>

      {/* KPIs rápidos de inventario */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-5 elevation-card">
          <p className="text-xs font-semibold tracking-wider text-[#444840] uppercase">
            Valor Total en Despensa
          </p>
          <p className="mt-2 font-heritage text-2xl font-semibold text-[#1b1c18] tabular-nums">
            {formatCurrency(inventoryMetrics.totalValue)}
          </p>
          <p className="mt-1 text-xs text-[#444840] tabular-nums">
            {inventory.length} insumos activos en hoja
          </p>
        </div>

        <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-5 elevation-card">
          <p className="text-xs font-semibold tracking-wider text-[#444840] uppercase">
            Alertas de Stock Bajo
          </p>
          <p className="mt-2 font-heritage text-2xl font-semibold text-[#c8832b] tabular-nums">
            {inventoryMetrics.lowCount} insumos
          </p>
          <p className="mt-1 text-xs text-[#444840]">
            Por debajo o en su mínimo de seguridad
          </p>
        </div>

        <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-5 elevation-card">
          <p className="text-xs font-semibold tracking-wider text-[#444840] uppercase">
            Insumos Agotados
          </p>
          <p className="mt-2 font-heritage text-2xl font-semibold text-[#a83b2e] tabular-nums">
            {inventoryMetrics.outCount} insumos
          </p>
          <p className="mt-1 text-xs text-[#444840]">
            Requieren reposición inmediata
          </p>
        </div>
      </div>

      {/* Barra de búsqueda y filtros */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#74786f]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              subTab === 'inventario'
                ? 'Buscar insumo, categoría o proveedor...'
                : 'Buscar platillo o ingrediente clave...'
            }
            className="w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#fcfbf7] py-2.5 pr-4 pl-10 text-sm text-[#1b1c18] outline-none focus:border-[#334529] focus:ring-2 focus:ring-[#334529]/15"
          />
        </div>

        {subTab === 'inventario' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'todos', label: 'Todos' },
                { id: 'optimo', label: 'Óptimo' },
                { id: 'bajo', label: 'Stock Bajo' },
                { id: 'agotado', label: 'Agotado' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStockFilter(f.id)}
                className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  stockFilter === f.id
                    ? 'bg-[#334529] text-white'
                    : 'border border-[#e4dec3] bg-[#fcfbf7] text-[#444840] hover:bg-[#f0eee7]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Contenido de Sub-pestaña */}
      {isLoading ? (
        <div className="h-[260px] animate-pulse rounded-2xl border border-[#e4dec3] bg-[#fcfbf7]" />
      ) : subTab === 'inventario' ? (
        <div className="overflow-hidden rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] elevation-card">
          {filteredInventory.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-[#444840]">
              No se encontraron insumos que coincidan con el filtro actual.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b-[1.5px] border-[#e4dec3] bg-[#f0eee7] text-xs font-semibold tracking-wider text-[#444840] uppercase">
                    <th className="px-5 py-3">Insumo</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-right">Existencia</th>
                    <th className="px-4 py-3 text-right">Mínimo</th>
                    <th className="px-4 py-3 text-right">Costo Unit.</th>
                    <th className="px-4 py-3">Proveedor · Actualización</th>
                    <th className="px-5 py-3 text-right">Ajuste y Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e4dec3]/70">
                  {filteredInventory.map((item) => {
                    const st = getStockState(item);
                    return (
                      <tr
                        key={`${item.id}-${item.rowNumber}`}
                        className="transition-colors hover:bg-[#f4efe6]"
                      >
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-[#1b1c18]">
                            {item.insumo}
                          </div>
                          <div className="text-xs text-[#74786f]">
                            {item.categoria}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {st === 'optimo' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#476c46]">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Óptimo
                            </span>
                          )}
                          {st === 'bajo' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#c8832b]">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Stock Bajo
                            </span>
                          )}
                          {st === 'agotado' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#a83b2e]">
                              <XCircle className="h-3.5 w-3.5" />
                              Agotado
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-[#1b1c18] tabular-nums whitespace-nowrap">
                          {formatNumber(item.stockActual, 1)} {item.unidad}
                        </td>
                        <td className="px-4 py-3.5 text-right text-[#444840] tabular-nums whitespace-nowrap">
                          {formatNumber(item.stockMinimo, 1)} {item.unidad}
                        </td>
                        <td className="px-4 py-3.5 text-right text-[#1b1c18] tabular-nums whitespace-nowrap">
                          {formatCurrency(item.costoUnitario)}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#444840]">
                          <span>{item.proveedor || 'Sin proveedor'}</span>
                          <span className="mx-1.5 text-[#74786f]">·</span>
                          <span className="tabular-nums">
                            {formatShortDate(item.ultimaActualizacion)}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleQuickAdjust(item, -1)}
                              disabled={item.stockActual <= 0}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#d8d1c0] bg-[#faf8f3] text-[#1b1c18] transition-colors hover:bg-[#eae8e1] disabled:opacity-40"
                              title="Restar 1 unidad"
                              aria-label={`Restar 1 ${item.unidad} de ${item.insumo}`}
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickAdjust(item, 1)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#d8d1c0] bg-[#faf8f3] text-[#1b1c18] transition-colors hover:bg-[#eae8e1]"
                              title="Sumar 1 unidad"
                              aria-label={`Sumar 1 ${item.unidad} de ${item.insumo}`}
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditInventory(item)}
                              className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#444840] hover:bg-[#e4e2dc] hover:text-[#1b1c18]"
                              title="Editar insumo"
                              aria-label={`Editar ${item.insumo}`}
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteInventoryClick(item)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#a83b2e] hover:bg-[#ffdad6]"
                              title="Eliminar insumo"
                              aria-label={`Eliminar ${item.insumo}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredRecipes.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] px-6 py-12 text-center text-sm text-[#444840]">
              No hay recetas que coincidan con tu búsqueda.
            </div>
          ) : (
            filteredRecipes.map((rec) => {
              const marginPct =
                rec.precioVenta > 0
                  ? ((rec.precioVenta - rec.costoPorcion) / rec.precioVenta) * 100
                  : 0;
              return (
                <article
                  key={`${rec.id}-${rec.rowNumber}`}
                  className="flex flex-col justify-between rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-5 elevation-card"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-medium text-[#74786f]">
                          {rec.categoria} · {rec.porcionesLote} porciones/lote
                        </p>
                        <h3 className="mt-1 font-heritage text-xl font-semibold text-[#1b1c18]">
                          {rec.platillo}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditRecipe(rec)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#444840] hover:bg-[#f0eee7] hover:text-[#1b1c18]"
                          aria-label={`Editar receta ${rec.platillo}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRecipeClick(rec)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#a83b2e] hover:bg-[#ffdad6]"
                          aria-label={`Eliminar receta ${rec.platillo}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-[#444840]">
                      {rec.ingredientesClave || 'Sin ingredientes clave detallados'}
                    </p>
                  </div>

                  <div className="mt-5 grid grid-cols-3 gap-2 border-t border-[#e4dec3] pt-4 text-sm">
                    <div>
                      <p className="text-[11px] font-semibold text-[#74786f] uppercase">
                        Costo Porción
                      </p>
                      <p className="mt-0.5 font-semibold text-[#1b1c18] tabular-nums">
                        {formatCurrency(rec.costoPorcion)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold text-[#74786f] uppercase">
                        Precio Carta
                      </p>
                      <p className="mt-0.5 font-semibold text-[#1b1c18] tabular-nums">
                        {formatCurrency(rec.precioVenta)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] font-semibold text-[#74786f] uppercase">
                        Margen Bruto
                      </p>
                      <p
                        className={`mt-0.5 font-semibold tabular-nums ${
                          marginPct >= 65 ? 'text-[#476c46]' : 'text-[#c8832b]'
                        }`}
                      >
                        {marginPct.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Modal Insumo */}
      {invModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1b1c18]/45 px-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-3xl border border-[#e4dec3] bg-[#fcfbf7] p-6 elevation-dialog">
            <div className="flex items-center justify-between">
              <h2 className="font-heritage text-xl font-semibold text-[#1b1c18]">
                {editingInv ? 'Editar Insumo' : 'Agregar Nuevo Insumo'}
              </h2>
              <button
                type="button"
                onClick={() => setInvModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#444840] hover:bg-[#f0eee7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleInventorySubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Nombre del Insumo
                  </label>
                  <input
                    type="text"
                    required
                    value={invName}
                    onChange={(e) => setInvName(e.target.value)}
                    placeholder="Ej. Harina de Trigo"
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm outline-none focus:border-[#334529]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Categoría
                  </label>
                  <select
                    value={invCat}
                    onChange={(e) => setInvCat(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm outline-none focus:border-[#334529]"
                  >
                    {['Cárnicos', 'Panadería', 'Lácteos', 'Verduras', 'Frutas', 'Despensa', 'Bebidas'].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Stock Actual
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    required
                    value={invStock}
                    onChange={(e) => setInvStock(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3 py-2.5 text-sm tabular-nums outline-none focus:border-[#334529]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Unidad
                  </label>
                  <input
                    type="text"
                    required
                    value={invUnit}
                    onChange={(e) => setInvUnit(e.target.value)}
                    placeholder="kg / L / pza"
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3 py-2.5 text-sm outline-none focus:border-[#334529]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Mínimo
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    required
                    value={invMin}
                    onChange={(e) => setInvMin(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3 py-2.5 text-sm tabular-nums outline-none focus:border-[#334529]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Costo Unitario (MXN)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={invCost}
                    onChange={(e) => setInvCost(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm tabular-nums outline-none focus:border-[#334529]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Proveedor
                  </label>
                  <input
                    type="text"
                    value={invSupplier}
                    onChange={(e) => setInvSupplier(e.target.value)}
                    placeholder="Ej. Rancho El Laurel"
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm outline-none focus:border-[#334529]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setInvModalOpen(false)}
                  className="min-h-[44px] rounded-lg border border-[#4a5d3f] px-5 py-2 text-sm font-semibold text-[#334529]"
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

      {/* Modal Receta */}
      {recModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1b1c18]/45 px-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-3xl border border-[#e4dec3] bg-[#fcfbf7] p-6 elevation-dialog">
            <div className="flex items-center justify-between">
              <h2 className="font-heritage text-xl font-semibold text-[#1b1c18]">
                {editingRec ? 'Editar Receta y Costos' : 'Nueva Receta de Producción'}
              </h2>
              <button
                type="button"
                onClick={() => setRecModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#444840] hover:bg-[#f0eee7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleRecipeSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Nombre del Platillo
                  </label>
                  <input
                    type="text"
                    required
                    value={recName}
                    onChange={(e) => setRecName(e.target.value)}
                    placeholder="Ej. Estofado de Res"
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm outline-none focus:border-[#334529]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Categoría
                  </label>
                  <select
                    value={recCat}
                    onChange={(e) => setRecCat(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm outline-none focus:border-[#334529]"
                  >
                    {['Platos de Fondo', 'Panadería y Postres', 'Entradas', 'Bebidas'].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Porciones / Lote
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={recPortions}
                    onChange={(e) => setRecPortions(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3 py-2.5 text-sm tabular-nums outline-none focus:border-[#334529]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Costo Lote (MXN)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={recBatchCost}
                    onChange={(e) => setRecBatchCost(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3 py-2.5 text-sm tabular-nums outline-none focus:border-[#334529]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1b1c18]">
                    Precio Venta
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={recSalePrice}
                    onChange={(e) => setRecSalePrice(e.target.value)}
                    className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3 py-2.5 text-sm tabular-nums outline-none focus:border-[#334529]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1b1c18]">
                  Ingredientes Clave
                </label>
                <input
                  type="text"
                  value={recIngredients}
                  onChange={(e) => setRecIngredients(e.target.value)}
                  placeholder="Ej. Chambarete, vino tinto, zanahoria, hierbas"
                  className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm outline-none focus:border-[#334529]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setRecModalOpen(false)}
                  className="min-h-[44px] rounded-lg border border-[#4a5d3f] px-5 py-2 text-sm font-semibold text-[#334529]"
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
