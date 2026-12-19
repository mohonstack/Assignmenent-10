/**
 * /funding — placeholder for the funding module (campaigns + donations),
 * which is still a server-side scaffold (501). The navbar links here for
 * signed-in members, so the page explains what is coming and points back
 * to the working flows.
 */
import Link from 'next/link';

export const metadata = {
  title: 'Funding — LifeDrop',
  description: 'Crowdfunding campaigns for patients and blood drives — coming soon to LifeDrop.',
};

const PLANNED = [
  { icon: '🎯', title: 'Crowdfunding campaigns', body: 'Raise money for treatment, transport and blood-related care for patients in need.' },
  { icon: '🔒', title: 'Secure checkout', body: 'Payments through trusted gateways with a receipt for every transaction.' },
  { icon: '📊', title: 'Live progress', body: 'Track every campaign goal, contribution and payout in one place.' },
];

export default function FundingPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16">
      <div
        className="rounded-3xl border border-base-300 bg-base-100 p-8 text-center shadow-sm md:p-12"
        data-testid="funding-soon"
      >
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-primary/10 text-3xl" aria-hidden="true">
          🩸
        </div>
        <span className="mt-5 inline-block rounded-full bg-warning/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-warning">
          Coming soon
        </span>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">Funding &amp; campaigns</h1>
        <p className="mx-auto mt-3 max-w-lg text-base-content/70">
          We are building the funding module right now — until it launches, you can already open
          donation requests and find donors across Bangladesh.
        </p>

        <ul className="mt-8 grid gap-4 text-left sm:grid-cols-3">
          {PLANNED.map((item) => (
            <li key={item.title} className="rounded-2xl border border-base-300 bg-base-200/60 p-4">
              <span className="text-xl" aria-hidden="true">
                {item.icon}
              </span>
              <h2 className="mt-2 text-sm font-bold">{item.title}</h2>
              <p className="mt-1 text-xs text-base-content/70">{item.body}</p>
            </li>
          ))}
        </ul>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/donation-requests" className="btn btn-primary rounded-full">
            Browse open requests
          </Link>
          <Link href="/search" className="btn btn-outline rounded-full">
            Search donors
          </Link>
        </div>
      </div>
    </div>
  );
}
