'use client';

/**
 * Reusable button — DaisyUI `btn` variants plus a loading state.
 *
 * @param {{variant?: 'primary'|'neutral'|'ghost'|'error', size?: 'sm'|'md'|'lg',
 *          loading?: boolean, block?: boolean}} props
 */
const VARIANTS = {
  primary: 'btn-primary',
  neutral: 'btn-neutral',
  ghost: 'btn-ghost',
  error: 'btn-error',
};

export default function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  block = false,
  type = 'button',
  disabled,
  className = '',
  children,
  ...rest
}) {
  const sizeClass = size === 'sm' ? 'btn-sm' : size === 'lg' ? 'btn-lg' : '';
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`btn rounded-full ${VARIANTS[variant] || VARIANTS.primary} ${sizeClass} ${block ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {loading && <span className="loading loading-spinner loading-xs" aria-hidden="true" />}
      {children}
    </button>
  );
}
