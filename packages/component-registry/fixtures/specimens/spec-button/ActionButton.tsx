import type { ReactElement, ReactNode } from 'react';

export interface ButtonSpecimenProps {
  label: string;
  variant?: 'primary' | 'secondary' | 'destructive';
  disabled?: boolean;
  loading?: boolean;
  onClick?: () => void;
  children?: ReactNode;
}

export function ActionButton({
  label,
  variant = 'primary',
  disabled = false,
  loading = false,
  onClick,
  children,
}: ButtonSpecimenProps): ReactElement {
  const cls =
    variant === 'secondary'
      ? 'uif-btn uif-btn-secondary'
      : variant === 'destructive'
        ? 'uif-btn uif-btn-danger'
        : 'uif-btn';
  return (
    <button
      type="button"
      className={cls}
      data-primary="true"
      disabled={disabled || loading}
      aria-busy={loading ? 'true' : undefined}
      onClick={onClick}
    >
      {loading ? 'Saving...' : (children ?? label)}
    </button>
  );
}
