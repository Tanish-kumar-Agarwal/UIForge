import type { ReactElement } from 'react';

export interface ChartPoint {
  label: string;
  value: number;
}

export interface AccessibleBarChartProps {
  title: string;
  summary: string;
  points: ReadonlyArray<ChartPoint>;
}

export function AccessibleBarChart({
  title,
  summary,
  points,
}: AccessibleBarChartProps): ReactElement {
  return (
    <figure className="uif-card" aria-label={title} style={{ margin: 0, maxWidth: '460px' }}>
      <h2 style={{ fontSize: '1.125rem', margin: '0 0 8px 0' }}>{title}</h2>
      <svg
        viewBox="0 0 320 140"
        role="img"
        aria-label={summary}
        style={{ width: '100%', height: 'auto', display: 'block' }}
      >
        <title>{title}</title>
        <desc>{summary}</desc>
        <line
          x1="20"
          y1="110"
          x2="300"
          y2="110"
          stroke="var(--uif-border-default)"
          strokeWidth={1}
        />
        {points.map((pt, idx) => {
          const h = Math.min(80, Math.max(4, pt.value));
          const x = 36 + idx * 68;
          return (
            <g key={pt.label}>
              <rect
                x={x}
                y={110 - h}
                width={44}
                height={h}
                rx={4}
                fill="var(--uif-action-primary)"
              />
              <text
                x={x + 22}
                y={104 - h}
                textAnchor="middle"
                fontSize={11}
                fill="var(--uif-fg-primary)"
              >
                {pt.value}
              </text>
              <text
                x={x + 22}
                y={128}
                textAnchor="middle"
                fontSize={11}
                fill="var(--uif-fg-secondary)"
              >
                {pt.label}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption
        style={{ marginTop: '8px', fontSize: '0.875rem', color: 'var(--uif-fg-secondary)' }}
      >
        {summary}
      </figcaption>
    </figure>
  );
}
