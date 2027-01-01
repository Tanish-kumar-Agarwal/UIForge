import type { ReactElement } from 'react';

export interface TableRowRecord {
  id: string;
  service: string;
  region: string;
  latencyMs: number;
}

export interface ResponsiveTableProps {
  caption: string;
  rows: ReadonlyArray<TableRowRecord>;
}

export function ResponsiveTable({ caption, rows }: ResponsiveTableProps): ReactElement {
  return (
    <div className="uif-scroll-2d uif-card" data-localized-scroll="true">
      <table
        style={{ width: '100%', minWidth: '480px', borderCollapse: 'collapse', textAlign: 'start' }}
      >
        <caption style={{ textAlign: 'start', fontWeight: 700, marginBottom: '8px' }}>
          {caption}
        </caption>
        <thead>
          <tr>
            <th
              scope="col"
              style={{ padding: '10px', borderBottom: '2px solid var(--uif-border-default)' }}
            >
              <button
                type="button"
                style={{
                  minHeight: '36px',
                  padding: '6px 10px',
                  background: 'transparent',
                  color: 'var(--uif-fg-primary)',
                  border: '1px solid var(--uif-border-default)',
                  borderRadius: '4px',
                  cursor: 'pointer',
                }}
              >
                Service
              </button>
            </th>
            <th
              scope="col"
              style={{ padding: '10px', borderBottom: '2px solid var(--uif-border-default)' }}
            >
              Region
            </th>
            <th
              scope="col"
              style={{
                padding: '10px',
                borderBottom: '2px solid var(--uif-border-default)',
                textAlign: 'end',
              }}
            >
              Latency (ms)
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td style={{ padding: '10px', borderBottom: '1px solid var(--uif-surface-muted)' }}>
                {row.service}
              </td>
              <td style={{ padding: '10px', borderBottom: '1px solid var(--uif-surface-muted)' }}>
                {row.region}
              </td>
              <td
                style={{
                  padding: '10px',
                  borderBottom: '1px solid var(--uif-surface-muted)',
                  textAlign: 'end',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {row.latencyMs}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
