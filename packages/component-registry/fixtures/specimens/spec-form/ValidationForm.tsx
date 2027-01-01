import { useState, type ReactElement } from 'react';

export interface ValidationFormProps {
  emailLabel: string;
  submitLabel?: string;
  onSubmitEmail?: (email: string) => void;
}

export function ValidationForm({
  emailLabel,
  submitLabel = 'Save changes',
  onSubmitEmail,
}: ValidationFormProps): ReactElement {
  const [invalid, setInvalid] = useState(false);
  const [message, setMessage] = useState('Enter a valid work email address.');

  const handleSubmit = (event: unknown): void => {
    const evt = event as { preventDefault?: () => void };
    evt.preventDefault?.();
    setInvalid(true);
    setMessage('Please provide a valid email address before saving.');
    onSubmitEmail?.('');
  };

  return (
    <form
      aria-label="Account email settings"
      className="uif-card"
      style={{ maxWidth: '420px', display: 'grid', gap: '12px' }}
      onSubmit={handleSubmit}
    >
      <h1 style={{ fontSize: '1.25rem', margin: 0 }}>Account Email</h1>
      <label htmlFor="uif-email-input" style={{ fontWeight: 600 }}>
        {emailLabel}
      </label>
      <input
        id="uif-email-input"
        name="email"
        type="email"
        required={true}
        aria-invalid={invalid ? 'true' : undefined}
        aria-describedby="uif-email-error"
        style={{
          minHeight: '44px',
          padding: '8px 12px',
          border: '1px solid var(--uif-border-default)',
          borderRadius: 'var(--uif-radius-control)',
          background: 'var(--uif-surface-elevated)',
          color: 'var(--uif-fg-primary)',
          width: '100%',
        }}
      />
      <p
        id="uif-email-error"
        role="status"
        style={{
          margin: 0,
          color: invalid ? 'var(--uif-action-danger)' : 'var(--uif-fg-secondary)',
          fontSize: '0.875rem',
        }}
      >
        {message}
      </p>
      <button type="submit" className="uif-btn" data-primary="true">
        {submitLabel}
      </button>
    </form>
  );
}
