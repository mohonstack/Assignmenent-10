'use client';

/**
 * Confirmation modal for destructive / state-changing actions (delete,
 * cancel, accept, done). While `loading` is true both buttons are disabled
 * so the action cannot be fired twice.
 *
 * Optional `children` render inside the modal body after the explanation —
 * used by the Donate flow to show the signed-in donor's identity as
 * read-only fields before the assignment happens.
 *
 * Test ids: confirm-action (the confirm button), confirm-cancel.
 *
 * @param {{open: boolean, title: string, body: string,
 *          children?: React.ReactNode,
 *          confirmLabel?: string, tone?: 'primary'|'error',
 *          loading?: boolean, onConfirm: () => void,
 *          onClose: () => void}} props
 */
import Modal from './Modal';
import Button from './Button';

export default function ConfirmDialog({
  open,
  title,
  body,
  children,
  confirmLabel = 'Confirm',
  tone = 'primary',
  loading = false,
  onConfirm,
  onClose,
}) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={loading ? undefined : onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading} data-testid="confirm-cancel">
            Cancel
          </Button>
          <Button
            variant={tone === 'error' ? 'error' : 'primary'}
            loading={loading}
            onClick={onConfirm}
            data-testid="confirm-action"
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p data-testid="confirm-body">{body}</p>
      {children}
    </Modal>
  );
}
