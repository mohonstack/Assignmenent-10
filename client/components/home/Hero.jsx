/**
 * Landing hero — the unique banner section: deep-red gradient, dot grid,
 * a large blood-drop-with-heartbeat visual, floating fact chips and the
 * two primary calls to action (join / search). Static (server-safe).
 */
import Link from 'next/link';

function HeartbeatDrop({ className = '' }) {
  return (
    <svg viewBox="0 0 200 260" className={className} aria-hidden="true">
      <path
        d="M100 14C100 14 26 106 26 162a74 74 0 0 0 148 0C174 106 100 14 100 14Z"
        fill="rgba(255,255,255,0.12)"
        stroke="rgba(255,255,255,0.65)"
        strokeWidth="3"
      />
      <polyline
        points="46,166 78,166 90,140 106,196 120,164 156,164"
        fill="none"
        stroke="#ffffff"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Small white line icon inside a hero fact chip (stroke = currentColor). */
function ChipIcon({ children }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="mr-1.5 inline-block h-4 w-4 align-[-2px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const CHIP_ICONS = {
  clock: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  heart: <path d="M12 20.3 4.9 13.2a4.8 4.8 0 0 1 0-6.8 4.8 4.8 0 0 1 6.8 0l.3.3.3-.3a4.8 4.8 0 0 1 6.8 0 4.8 4.8 0 0 1 0 6.8Z" />,
  repeat: (
    <>
      <path d="M20 12a8 8 0 1 1-2.34-5.66" />
      <path d="M20 4.5V9h-4.5" />
    </>
  ),
};

function Chip({ className, children }) {
  return (
    <span
      className={`absolute rounded-full bg-white/15 px-4 py-2 text-sm font-semibold text-white shadow-lg ring-1 ring-white/30 backdrop-blur ${className}`}
    >
      {children}
    </span>
  );
}

export default function Hero() {
  return (
    <section className="ld-hero relative overflow-hidden text-white">
      {/* Decorative layers */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_25%_25%,rgba(255,255,255,0.9)_1.5px,transparent_1.5px)] [background-size:30px_30px]"
      />
      <div aria-hidden="true" className="absolute -left-28 -top-28 h-72 w-72 rounded-full bg-white/10 blur-3xl" />

      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
        {/* Copy */}
        <div className="text-center md:text-left">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest ring-1 ring-white/30">
            <span className="h-2 w-2 rounded-full bg-white" aria-hidden="true" />
            Blood donation network · Bangladesh
          </span>
          <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
            Your ten minutes can rewrite someone&apos;s tomorrow.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base text-white/85 md:mx-0 md:text-lg">
            {`LifeDrop connects voluntary donors with the patients who need them. Search donors near
            you, open a blood request in minutes, and turn a simple act into a second chance.`}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3 md:justify-start">
            <Link
              href="/register"
              className="btn rounded-full bg-white px-7 text-primary shadow-lg hover:bg-red-50"
              data-testid="hero-join"
            >
              Join as a donor
            </Link>
            <Link
              href="/search"
              className="btn rounded-full border border-white/70 bg-transparent px-7 text-white hover:border-white hover:bg-white/15"
              data-testid="hero-search"
            >
              Search donors
            </Link>
          </div>
          <p className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs font-medium text-white/70 md:justify-start">
            <span>✓ Free to join</span>
            <span>✓ Profile stays private</span>
            <span>✓ 64 districts covered</span>
          </p>
        </div>

        {/* Visual */}
        <div className="relative mx-auto h-72 w-72 sm:h-80 sm:w-80 lg:h-96 lg:w-96">
          <div
            aria-hidden="true"
            className="anim-ring absolute inset-6 rounded-full border-2 border-white/40"
          />
          <div
            aria-hidden="true"
            className="anim-ring absolute inset-6 rounded-full border-2 border-white/30"
            style={{ animationDelay: '1.4s' }}
          />
          <HeartbeatDrop className="anim-float absolute inset-0 m-auto h-full w-full drop-shadow-2xl" />
          <Chip className="anim-float left-0 top-6">
            <ChipIcon>{CHIP_ICONS.clock}</ChipIcon>
            10-minute donation
          </Chip>
          <Chip className="anim-float-slow right-0 top-1/3">
            <ChipIcon>{CHIP_ICONS.heart}</ChipIcon>
            Up to 3 lives
          </Chip>
          <Chip className="anim-float-slow bottom-6 left-4">
            <ChipIcon>{CHIP_ICONS.repeat}</ChipIcon>
            Every 8–12 weeks
          </Chip>
        </div>
      </div>

      {/* Wave separator into the stats band */}
      <svg
        viewBox="0 0 1440 64"
        preserveAspectRatio="none"
        className="absolute bottom-0 left-0 h-10 w-full text-base-100"
        aria-hidden="true"
      >
        <path d="M0 64h1440V28C1080 56 720 0 360 24 240 32 120 48 0 56Z" fill="currentColor" />
      </svg>
    </section>
  );
}
