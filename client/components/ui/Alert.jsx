'use client';

/**
 * Reusable inline alert for success / error / info messages.
 *
 * @param {{tone: 'success'|'error'|'info', title?: string,
 *          onDismiss?: () => void}} props
 */
const TONES = {
  success: 'alert-success',
  error: 'alert-error',
  info: 'alert-info',
};

export default function Alert({ tone = 'info', title, children, onDismiss }) {
  return (
    <div className={`alert ${TONES[tone] || TONES.info} text-left`} role={tone === 'error' ? 'alert' : 'status'}>
      <div className="flex-1">
        {title && <h3 className="font-semibold">{title}</h3>}
        {children && <div className="text-sm">{children}</div>}
      </div>
      {onDismiss && (
        <button type="button" className="btn btn-ghost btn-xs" onClick={onDismiss} aria-label="Dismiss message">
          ✕
        </button>
      )}
    </div>
  );
}
