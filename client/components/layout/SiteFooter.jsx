/**
 * Public website footer — brand blurb + socials, explore/get-started links
 * and the contact block. Server-safe (no hooks) so the (public) layout can
 * render it from a server component.
 */
import Link from 'next/link';
import LogoMark from '@/components/layout/LogoMark';
import { CONTACT, SITE_NAME, SITE_TAGLINE, SOCIALS } from '@/data/site';

function FooterColumn({ title, children }) {
  return (
    <div>
      <h3 className="text-sm font-semibold uppercase tracking-wider text-white/50">{title}</h3>
      <ul className="mt-3 flex flex-col gap-2 text-sm">{children}</ul>
    </div>
  );
}

function FooterLink({ href, children }) {
  return (
    <li>
      <Link href={href} className="text-white/70 transition hover:text-white">
        {children}
      </Link>
    </li>
  );
}

function SocialIcon({ label, href }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={label}
      className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white/80 transition hover:bg-primary hover:text-white"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
        <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 3a7 7 0 0 1 7 7 7 7 0 0 1-7 7 7 7 0 0 1-7-7 7 7 0 0 1 7-7Zm0 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" />
      </svg>
    </a>
  );
}

export default function SiteFooter() {
  return (
    <footer className="bg-[#160b0d] text-[#f6e7e9]">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2 lg:col-span-1">
          <div className="flex items-center gap-2">
            <LogoMark className="h-8 w-8" />
            <span className="text-lg font-extrabold">{SITE_NAME}</span>
          </div>
          <p className="mt-3 max-w-xs text-sm text-white/60">
            {SITE_TAGLINE}. Connecting voluntary donors with patients who need them — one request, one
            donor, one saved life at a time.
          </p>
          <div className="mt-4 flex gap-2">
            {SOCIALS.map((social) => (
              <SocialIcon key={social.label} {...social} />
            ))}
          </div>
        </div>

        <FooterColumn title="Explore">
          <FooterLink href="/">Home</FooterLink>
          <FooterLink href="/donation-requests">Donation requests</FooterLink>
          <FooterLink href="/search">Find donors</FooterLink>
          <FooterLink href="/funding">Funding</FooterLink>
        </FooterColumn>

        <FooterColumn title="Get started">
          <FooterLink href="/register">Join as a donor</FooterLink>
          <FooterLink href="/login">Login</FooterLink>
          <FooterLink href="/dashboard">Dashboard</FooterLink>
        </FooterColumn>

        <FooterColumn title="Contact">
          <li className="text-white/70">{CONTACT.address}</li>
          <li>
            <a href={`tel:${CONTACT.phoneHref}`} className="text-white/70 transition hover:text-white">
              {CONTACT.phone}
            </a>
          </li>
          <li>
            <a href={`mailto:${CONTACT.email}`} className="text-white/70 transition hover:text-white">
              {CONTACT.email}
            </a>
          </li>
          <li className="text-white/70">{CONTACT.hours}</li>
        </FooterColumn>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-white/50 sm:flex-row">
          <span>
            © {new Date().getFullYear()} {SITE_NAME} — built for safer transfusions.
          </span>
          <span>
            District &amp; upazila data from{' '}
            <a
              href="https://github.com/nuhil/bangladesh-geocode"
              target="_blank"
              rel="noreferrer"
              className="underline transition hover:text-white"
            >
              bangladesh-geocode
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
