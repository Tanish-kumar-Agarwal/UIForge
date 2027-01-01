import type { ReactElement } from 'react';

export interface MetricCardProps {
  title: string;
  value: string;
  deltaLabel?: string;
  status?: 'positive' | 'neutral' | 'warning';
}

export function MetricCard({
  title,
  value,
  deltaLabel,
  status = 'neutral',
}: MetricCardProps): ReactElement {
  return (
    <article className="uif-card" aria-label={title} style={{ maxWidth: '340px' }}>
      <h2
        style={{
          fontSize: '1rem',
          margin: '0 0 8px 0',
          color: 'var(--uif-fg-secondary)',
          fontWeight: 600,
        }}
      >
        {title}
      </h2>
      <p
        style={{
          fontSize: '2rem',
          lineHeight: 1.15,
          margin: '0 0 8px 0',
          fontWeight: 700,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {value}
      </p>
      {deltaLabel ? (
        <span
          data-status={status}
          data-check-contrast="true"
          style={{
            display: 'inline-block',
            padding: '4px 8px',
            border: '1px solid var(--uif-border-default)',
            borderRadius: 'var(--uif-radius-control)',
            fontSize: '0.875rem',
            color: 'var(--uif-fg-primary)',
          }}
        >
          {deltaLabel}
        </span>
      ) : null}
    </article>
  );
}
