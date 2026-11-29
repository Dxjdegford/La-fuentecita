import { useMemo, useState } from 'react';
import {
  formatAxisDate,
  formatCompactCurrency,
  formatCurrency,
} from '../utils/formatters';

export interface DailyChartPoint {
  fecha: string;
  ingresos: number;
  costoInsumos: number;
  ordenes: number;
}

interface RevenueTrendChartProps {
  points: DailyChartPoint[];
}

export function RevenueTrendChart({ points }: RevenueTrendChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chartGeometry = useMemo(() => {
    const width = 680;
    const height = 270;
    const padLeft = 56;
    const padRight = 20;
    const padTop = 20;
    const padBottom = 38;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const maxVal = Math.max(
      1000,
      ...points.map((p) => Math.max(p.ingresos, p.costoInsumos))
    );
    const yMax = Math.ceil(maxVal / 1000) * 1000;

    const coords = points.map((pt, i) => {
      const x =
        points.length === 1
          ? padLeft + plotW / 2
          : padLeft + (i / (points.length - 1)) * plotW;
      const yRev = padTop + plotH - (pt.ingresos / yMax) * plotH;
      const yCost = padTop + plotH - (pt.costoInsumos / yMax) * plotH;
      return { ...pt, x, yRev, yCost };
    });

    const revLine = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.yRev}`)
      .join(' ');
    const costLine = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.yCost}`)
      .join(' ');

    const baselineY = padTop + plotH;
    const revArea =
      coords.length > 0
        ? `${revLine} L ${coords[coords.length - 1].x} ${baselineY} L ${coords[0].x} ${baselineY} Z`
        : '';

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
      value: yMax * ratio,
      y: padTop + plotH - ratio * plotH,
    }));

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      plotW,
      plotH,
      baselineY,
      coords,
      revLine,
      costLine,
      revArea,
      yTicks,
    };
  }, [points]);

  if (points.length === 0) {
    return (
      <div className="flex h-[270px] items-center justify-center rounded-xl bg-[#f6f4ed] text-sm text-[#444840]">
        No hay registros de ventas en este rango para graficar.
      </div>
    );
  }

  const activePoint =
    hoveredIdx !== null ? chartGeometry.coords[hoveredIdx] : null;

  return (
    <div className="relative w-full">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#444840]">
        <div className="flex items-center gap-5">
          <span className="inline-flex items-center gap-2 font-medium text-[#1b1c18]">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#334529]" />
            Ingresos brutos
          </span>
          <span className="inline-flex items-center gap-2 font-medium text-[#1b1c18]">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#d97736]" />
            Costo de insumos
          </span>
        </div>
        {activePoint ? (
          <span className="font-medium text-[#1b1c18] tabular-nums">
            {formatAxisDate(activePoint.fecha)} · Ingresos:{' '}
            {formatCurrency(activePoint.ingresos)} · Costo:{' '}
            {formatCurrency(activePoint.costoInsumos)}
          </span>
        ) : (
          <span>Pasa el cursor o toca un punto para ver el detalle diario</span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
        className="h-auto w-full overflow-visible select-none"
        role="img"
        aria-label="Gráfica de tendencia diaria de ingresos y costo de insumos"
      >
        <defs>
          <linearGradient id="oliveAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4a5d3f" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#4a5d3f" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {chartGeometry.yTicks.map((tick) => (
          <g key={tick.value}>
            <line
              x1={chartGeometry.padLeft}
              x2={chartGeometry.width - chartGeometry.padRight}
              y1={tick.y}
              y2={tick.y}
              stroke="#e4dec3"
              strokeWidth="1"
              strokeDasharray={tick.value === 0 ? undefined : '3 3'}
            />
            <text
              x={chartGeometry.padLeft - 8}
              y={tick.y + 4}
              textAnchor="end"
              className="fill-[#444840] text-[11px] tabular-nums"
            >
              {formatCompactCurrency(tick.value)}
            </text>
          </g>
        ))}

        {chartGeometry.revArea && (
          <path d={chartGeometry.revArea} fill="url(#oliveAreaGrad)" />
        )}

        <path
          d={chartGeometry.revLine}
          fill="none"
          stroke="#334529"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <path
          d={chartGeometry.costLine}
          fill="none"
          stroke="#d97736"
          strokeWidth="2"
          strokeDasharray="5 4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {activePoint && (
          <line
            x1={activePoint.x}
            x2={activePoint.x}
            y1={chartGeometry.padTop}
            y2={chartGeometry.baselineY}
            stroke="#74786f"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
        )}

        {chartGeometry.coords.map((pt, idx) => {
          const showLabel =
            chartGeometry.coords.length <= 8 ||
            idx === 0 ||
            idx === chartGeometry.coords.length - 1 ||
            idx % Math.ceil(chartGeometry.coords.length / 6) === 0;
          const isActive = hoveredIdx === idx;
          return (
            <g key={`${pt.fecha}-${idx}`}>
              {showLabel && (
                <text
                  x={pt.x}
                  y={chartGeometry.height - 10}
                  textAnchor="middle"
                  className="fill-[#444840] text-[11px] tabular-nums"
                >
                  {formatAxisDate(pt.fecha)}
                </text>
              )}

              <circle
                cx={pt.x}
                cy={pt.yRev}
                r={isActive ? 5.5 : 3.5}
                fill="#fcfbf7"
                stroke="#334529"
                strokeWidth="2.2"
              />
              <circle
                cx={pt.x}
                cy={pt.yCost}
                r={isActive ? 4.5 : 3}
                fill="#fcfbf7"
                stroke="#d97736"
                strokeWidth="2"
              />

              {/* Wide invisible hit target for effortless touch & mouse hovering */}
              <rect
                x={pt.x - 18}
                y={chartGeometry.padTop}
                width={36}
                height={chartGeometry.plotH + 20}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx(idx === hoveredIdx ? null : idx)}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export interface CategoryBreakdownItem {
  categoria: string;
  ingresos: number;
  ordenes: number;
  percentage: number;
}

export function CategoryBreakdownChart({
  items,
}: {
  items: CategoryBreakdownItem[];
}) {
  if (items.length === 0) {
    return (
      <div className="flex h-[220px] items-center justify-center rounded-xl bg-[#f6f4ed] text-sm text-[#444840]">
        Sin ventas por categoría para mostrar.
      </div>
    );
  }

  const barColors = ['#334529', '#76886a', '#d97736', '#c8832b', '#4a5d3f'];

  return (
    <div className="space-y-4">
      {items.map((item, idx) => (
        <div key={item.categoria} className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-semibold text-[#1b1c18]">
              {item.categoria}
            </span>
            <span className="text-xs text-[#444840] tabular-nums">
              {formatCurrency(item.ingresos)} · {item.percentage.toFixed(1)}%
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded bg-[#eae8e1]">
            <div
              className="h-full rounded transition-all duration-300"
              style={{
                width: `${Math.max(3, Math.min(100, item.percentage))}%`,
                backgroundColor: barColors[idx % barColors.length],
              }}
            />
          </div>
          <p className="text-xs text-[#74786f] tabular-nums">
            {item.ordenes} órdenes registradas
          </p>
        </div>
      ))}
    </div>
  );
}
