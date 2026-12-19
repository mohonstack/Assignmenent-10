/**
 * Blood-donation awareness section — four fact cards plus an eligibility
 * checklist. Static (server-safe) copy; the medical footnote keeps it honest.
 */
import Link from 'next/link';

const FACTS = [
  {
    icon: '🩸',
    title: 'Up to 3 lives',
    body: 'One unit can be separated into red cells, platelets and plasma — helping up to three different patients.',
  },
  {
    icon: '⏱',
    title: 'Every 2 seconds',
    body: 'Somewhere in a hospital someone needs blood — after trauma, during surgery, childbirth or cancer care.',
  },
  {
    icon: '💉',
    title: 'About 10 minutes',
    body: 'The draw itself is quick and uses sterile, single-use equipment. The whole visit is usually under an hour.',
  },
  {
    icon: '🔄',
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
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-xl" aria-hidden="true">
                {fact.icon}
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
