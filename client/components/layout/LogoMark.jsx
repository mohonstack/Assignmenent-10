/** LifeDrop logo mark — a blood drop with a heartbeat line inside. */
export default function LogoMark({ className = 'h-9 w-9' }) {
  return (
    <svg viewBox="0 0 40 40" className={className} role="img" aria-label="LifeDrop logo">
      <path
        d="M20 3.5C20 3.5 7.5 17.8 7.5 25.4a12.5 12.5 0 0 0 25 0C32.5 17.8 20 3.5 20 3.5Z"
        fill="url(#lifedrop-grad)"
      />
      <polyline
        points="10.5,25.5 15.5,25.5 17.8,21.4 21,30.2 23.6,25.5 29.5,25.5"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <defs>
        <linearGradient id="lifedrop-grad" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#ef4444" />
          <stop offset="1" stopColor="#b91c1c" />
        </linearGradient>
      </defs>
    </svg>
  );
}
