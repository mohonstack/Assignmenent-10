'use client';

/**
 * Reusable form field: label + control + optional hint/error.
 * The control is rendered by the caller (input / select) so the field stays
 * agnostic — it only wires up htmlFor/id, disabled styling and messages.
 *
 * @param {{label: string, htmlFor: string, hint?: string, error?: string|null,
 *          required?: boolean, className?: string,
 *          children: (props: object) => React.ReactNode}} props
 */
export default function FormField({ label, htmlFor, hint, error, required = false, className = '', children }) {
  return (
    <div className={`form-control w-full ${className}`}>
      <label htmlFor={htmlFor} className="label pb-1">
        <span className="label-text">
          {label}
          {required && <span className="text-error ml-1" aria-hidden="true">*</span>}
        </span>
      </label>
      {children({ id: htmlFor, 'aria-describedby': error ? `${htmlFor}-error` : undefined })}
      {hint && !error && (
        <span className="label pt-1">
          <span className="label-text-alt text-base-content/60">{hint}</span>
        </span>
      )}
      {error && (
        <span className="label pt-1">
          <span id={`${htmlFor}-error`} className="label-text-alt text-error" role="alert">
            {error}
          </span>
        </span>
      )}
    </div>
  );
}
