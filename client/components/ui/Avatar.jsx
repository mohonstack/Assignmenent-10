'use client';

/**
 * Reusable avatar: shows the uploaded image, or falls back to the user's
 * initial (first letter of the name) so the UI never shows a broken image.
 *
 * @param {{src?: string|null, name?: string, size?: 'sm'|'md'|'lg', className?: string}} props
 */
export default function Avatar({ src, name = '', size = 'md', className = '' }) {
  const sizeClass =
    size === 'sm' ? 'w-10 h-10 text-lg' : size === 'lg' ? 'w-24 h-24 text-3xl' : 'w-16 h-16 text-xl';

  const initial = (name.trim()[0] || '?').toUpperCase();

  return (
    <div className={`avatar placeholder ${className}`}>
      <div className={`rounded-full bg-primary text-primary-content ${sizeClass}`}>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={name ? `${name}'s avatar` : 'Avatar'} className="rounded-full object-cover w-full h-full" />
        ) : (
          <span aria-hidden="true">{initial}</span>
        )}
      </div>
    </div>
  );
}
