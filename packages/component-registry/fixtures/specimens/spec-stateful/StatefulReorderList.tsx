import { useState, type ReactElement } from 'react';

export interface ReorderItem {
  id: string;
  label: string;
}

export interface StatefulReorderListProps {
  heading: string;
  items: ReadonlyArray<ReorderItem>;
  onMove?: (id: string, direction: 'up' | 'down') => void;
}

export function StatefulReorderList({
  heading,
  items,
  onMove,
}: StatefulReorderListProps): ReactElement {
  const [ordered, setOrdered] = useState<ReadonlyArray<ReorderItem>>(items);
  const [statusText, setStatusText] = useState(
    'Use Up or Down buttons to reorder items without dragging.',
  );

  const move = (index: number, delta: -1 | 1): void => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= ordered.length) return;
    const copy = [...ordered];
    const current = copy[index];
    const target = copy[nextIdx];
    if (!current || !target) return;
    copy[index] = target;
    copy[nextIdx] = current;
    setOrdered(copy);
    setStatusText(`Moved ${current.label} ${delta < 0 ? 'up' : 'down'}.`);
    onMove?.(current.id, delta < 0 ? 'up' : 'down');
  };

  return (
    <section className="uif-card" aria-label={heading} style={{ maxWidth: '460px' }}>
      <h2 style={{ margin: '0 0 12px 0', fontSize: '1.125rem' }}>{heading}</h2>
      <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '8px' }}>
        {ordered.map((item, idx) => (
          <li
            key={item.id}
            data-reorder-item={item.id}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px',
              padding: '8px',
              border: '1px solid var(--uif-border-default)',
              borderRadius: 'var(--uif-radius-control)',
              flexWrap: 'wrap',
            }}
          >
            <span>{item.label}</span>
            <span style={{ display: 'flex', gap: '4px' }}>
              <button
                type="button"
                className="uif-btn uif-btn-secondary"
                data-move-up="true"
                aria-label={`Move ${item.label} up`}
                onClick={() => move(idx, -1)}
              >
                Up
              </button>
              <button
                type="button"
                className="uif-btn uif-btn-secondary"
                data-move-down="true"
                aria-label={`Move ${item.label} down`}
                onClick={() => move(idx, 1)}
              >
                Down
              </button>
            </span>
          </li>
        ))}
      </ol>
      <p
        role="status"
        style={{ margin: '12px 0 0 0', fontSize: '0.875rem', color: 'var(--uif-fg-secondary)' }}
      >
        {statusText}
      </p>
    </section>
  );
}
