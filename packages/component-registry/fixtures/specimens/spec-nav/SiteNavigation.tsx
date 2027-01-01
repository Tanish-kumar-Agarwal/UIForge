import type { ReactElement } from 'react';

export interface NavLinkItem {
  href: string;
  label: string;
  current?: boolean;
}

export interface SiteNavigationProps {
  ariaLabel: string;
  items: ReadonlyArray<NavLinkItem>;
}

export function SiteNavigation({ ariaLabel, items }: SiteNavigationProps): ReactElement {
  return (
    <header
      className="uif-card"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '12px',
      }}
    >
      <strong style={{ fontSize: '1rem' }}>UIForge Console</strong>
      <nav aria-label={ariaLabel} style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {items.map((item) => (
          <a
            key={item.href}
            href={item.href}
            aria-current={item.current ? 'page' : undefined}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              minHeight: '44px',
              padding: '8px 12px',
              color: item.current ? 'var(--uif-action-primary)' : 'var(--uif-fg-primary)',
              fontWeight: item.current ? 700 : 400,
              textDecoration: item.current ? 'underline' : 'none',
            }}
          >
            {item.label}
          </a>
        ))}
      </nav>
    </header>
  );
}
