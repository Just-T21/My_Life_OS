import React from 'react';
import { PeriodPoint } from '../../core/domain/analytics';
import { formatArabicDayMonth } from '../../core/domain/date';

interface WeeklyBarChartProps {
  data: PeriodPoint[];
}

export const WeeklyBarChart: React.FC<WeeklyBarChartProps> = ({ data }) => {
  return (
    <div className="space-y-3" dir="ltr">
      <div className="grid grid-cols-7 gap-2 items-end h-40 pt-4">
        {data.map((point) => {
          const heightPct = Math.max(6, point.completionRate);
          const hasDue = point.dueCount > 0;
          return (
            <div
              key={point.date}
              className="flex flex-col items-center justify-end h-full gap-1.5 group"
              title={`${formatArabicDayMonth(point.date)}: ${point.completionRate}% (${point.completedCount}/${point.dueCount})`}
            >
              <span
                className="text-[10px] font-semibold tabular-nums"
                style={{ color: 'var(--text-muted)' }}
              >
                {hasDue ? `${point.completionRate}%` : '—'}
              </span>
              <div
                className="w-full max-w-8 rounded-t-lg transition-all duration-300 relative overflow-hidden"
                style={{
                  height: `${hasDue ? heightPct : 8}%`,
                  backgroundColor: hasDue ? 'var(--accent)' : 'var(--bg-subtle)',
                  opacity: hasDue ? 0.9 : 0.6,
                }}
              />
              <span
                className="text-[10px] tabular-nums"
                style={{ color: 'var(--text-muted)' }}
              >
                {point.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface MonthlyTrendChartProps {
  data: PeriodPoint[];
}

export const MonthlyTrendChart: React.FC<MonthlyTrendChartProps> = ({ data }) => {
  if (data.length === 0) return null;

  const width = 600;
  const height = 160;
  const padX = 16;
  const padY = 18;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const points = data.map((d, idx) => {
    const x =
      data.length === 1
        ? width / 2
        : padX + (idx / (data.length - 1)) * innerW;
    const y = padY + innerH - (d.completionRate / 100) * innerH;
    return { x, y, ...d };
  });

  const polyline = points.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPath = `M ${points[0].x},${padY + innerH} L ${points
    .map((p) => `${p.x},${p.y}`)
    .join(' L ')} L ${points[points.length - 1].x},${padY + innerH} Z`;

  return (
    <div className="w-full" dir="ltr">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-40 overflow-visible"
        role="img"
        aria-label="مخطط الأداء الشهري"
      >
        {[0, 50, 100].map((tick) => {
          const y = padY + innerH - (tick / 100) * innerH;
          return (
            <g key={tick}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="var(--border-color)"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <text
                x={padX}
                y={y - 4}
                fill="var(--text-muted)"
                fontSize="10"
                textAnchor="start"
              >
                {tick}%
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="var(--accent-soft)" />
        <polyline
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={polyline}
        />
        {points.map((p) => (
          <circle
            key={p.date}
            cx={p.x}
            cy={p.y}
            r="3"
            fill="var(--bg-surface)"
            stroke="var(--accent)"
            strokeWidth="2"
          >
            <title>
              {formatArabicDayMonth(p.date)}: {p.completionRate}%
            </title>
          </circle>
        ))}
      </svg>
      <div
        className="flex justify-between text-[10px] px-1 tabular-nums"
        style={{ color: 'var(--text-muted)' }}
      >
        <span>{formatArabicDayMonth(data[0].date)}</span>
        <span>{formatArabicDayMonth(data[Math.floor(data.length / 2)].date)}</span>
        <span>{formatArabicDayMonth(data[data.length - 1].date)}</span>
      </div>
    </div>
  );
};
