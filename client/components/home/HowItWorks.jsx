/**
 * "How it works" band — three numbered steps on the deep-red secondary
 * background. Static (server-safe).
 */

const STEPS = [
  {
    title: 'Create your free profile',
    body: 'Sign up with your blood group and location. It takes a minute — and your contact details stay private.',
  },
  {
    title: 'Post a request or find a donor',
    body: 'Patients open a request in minutes; donors search by blood group, district and upazila to find a match.',
  },
  {
    title: 'Donate and keep it going',
    body: 'Accept a request, donate at the hospital and mark it done — then watch the next request come in.',
  },
];

export default function HowItWorks() {
  return (
    <section className="bg-secondary py-14 text-secondary-content md:py-20" aria-labelledby="how-heading">
      <div className="mx-auto max-w-6xl px-4">
        <div className="max-w-2xl">
          <span className="text-sm font-semibold uppercase tracking-widest text-secondary-content/70">
            How it works
          </span>
          <h2 id="how-heading" className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
            Three steps between you and a saved life
          </h2>
        </div>

        <ol className="mt-10 grid gap-6 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li
              key={step.title}
              className="relative rounded-2xl border border-white/15 bg-white/5 p-6 backdrop-blur"
              data-testid="how-step"
            >
              <span className="grid h-11 w-11 place-items-center rounded-full bg-white text-secondary text-lg font-extrabold">
                {index + 1}
              </span>
              <h3 className="mt-4 font-bold">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-secondary-content/80">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
