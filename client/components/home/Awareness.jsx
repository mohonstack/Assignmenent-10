/**
 * Blood-donation awareness section — four fact cards plus an eligibility
 * checklist. Static (server-safe) copy; the medical footnote keeps it honest.
 */
import Link from 'next/link';

/** Line icons (stroke = currentColor) for the four fact cards. */
const ICON_DROP = (
  <path d="M12 3.5s-6.5 7-6.5 10.9a6.5 6.5 0 0 0 13 0C18.5 10.5 12 3.5 12 3.5Z" />
);
const ICON_CLOCK = (
  <>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 7.5V12l3 2" />
  </>
);
const ICON_QUICK = <path d="M13 2.5 5.5 13.5H10L10.5 21.5 18.5 10.5H14L13 2.5Z" />;
const ICON_REPEAT = (
  <>
    <path d="M20 12a8 8 0 1 1-2.34-5.66" />
    <path d="M20 4.5V9h-4.5" />
  </>
);

const FACTS = [
  {
    icon: ICON_DROP,
    title: 'Up to 3 lives',
    body: 'One unit can be separated into red cells, platelets and plasma — helping up to three different patients.',
  },
  {
    icon: ICON_CLOCK,
    title: 'Every 2 seconds',
    body: 'Somewhere in a hospital someone needs blood — after trauma, during surgery, childbirth or cancer care.',
  },
  {
    icon: ICON_QUICK,
    title: 'About 10 minutes',
    body: 'The draw itself is quick and uses sterile, single-use equipment. The whole visit is usually under an hour.',
  },
  {
    icon: ICON_REPEAT,
    title: 'Every 8–12 weeks',
    body: 'Your body replenishes the donated cells within days, so most healthy donors can give again safely.',
  },
];

const ELIGIBILITY = [
  '18–60 years old',
  'At least 50 kg in weight',
  'Feeling healthy today',
  'No donation in the last 8–12 weeks',
  'Carrying a photo ID',
];

export default function Awareness() {
  return (
    <section className="bg-base-200 py-14 md:py-20" aria-labelledby="awareness-heading">
      <div className="mx-auto max-w-6xl px-4">
        <div className="max-w-2xl">
          <span className="text-sm font-semibold uppercase tracking-widest text-primary">Awareness</span>
          <h2 id="awareness-heading" className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
            Why give blood?
          </h2>
          <p className="mt-3 text-base-content/70">
            Blood cannot be manufactured — it only comes from people. Here is what a single donation
            does, and who can make it happen.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FACTS.map((fact) => (
            <article
              key={fact.title}
              className="rounded-2xl border border-base-300 bg-base-100 p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
              data-testid="awareness-card"
            >
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary" aria-hidden="true">
                <svg
                  viewBox="0 0 24 24"
                  className="h-6 w-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {fact.icon}
                </svg>
              </div>
              <h3 className="mt-4 font-bold">{fact.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-base-content/70">{fact.body}</p>
            </article>
          ))}
        </div>

        <div className="mt-8 grid gap-5 rounded-2xl border border-primary/25 bg-base-100 p-6 md:grid-cols-2 md:p-8">
          <div>
            <h3 className="text-xl font-bold">You can donate if…</h3>
            <p className="mt-2 text-sm text-base-content/70">
              A quick self-check before you register — the screening nurse makes the final call at
              the donation centre.
            </p>
            <Link
              href="/register"
              className="btn btn-primary btn-sm mt-4 rounded-full"
              data-testid="awareness-join"
            >
              Create your donor profile
            </Link>
          </div>
          <ul className="grid gap-2.5 content-start">
            {ELIGIBILITY.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-success/15 text-xs text-success" aria-hidden="true">
                  ✓
                </span>
                <span className="text-base-content/80">{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
