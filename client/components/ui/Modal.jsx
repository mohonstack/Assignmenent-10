'use client';

/**
 * Reusable DaisyUI modal shell (used by ConfirmDialog and any future
 * dialog). Renders nothing when closed; the backdrop click and the Close
 * button both call onClose (callers can pass a footer instead of Close).
 *
 * @param {{open: boolean, title: string, onClose?: () => void,
 *          footer?: React.ReactNode}} props
 */
export default function Modal({ open, title, onClose, footer, children }) {
  if (!open) return null;

  return (
    <div className="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div className="modal-box">
        <h3 id="modal-title" className="font-bold text-lg">
          {title}
        </h3>
        <div className="py-4 text-sm">{children}</div>
        <div className="modal-action">
          {footer ?? (
            <button type="button" className="btn" onClick={onClose} data-testid="modal-close">
              Close
            </button>
          )}
        </div>
      </div>
      <div className="modal-backdrop" aria-hidden="true" onClick={onClose} />
    </div>
  );
}
