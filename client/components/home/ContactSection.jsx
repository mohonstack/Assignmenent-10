'use client';

/**
 * Contact section — form on the left, contact information on the right.
 * The form validates with lib/public-rules (pure, unit-tested) and confirms
 * locally: there is no contact-inbox API yet (roadmap), so submitting shows
 * a success state and resets the form instead of pretending to send mail.
 */
import { useState } from 'react';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import FormField from '@/components/ui/FormField';
import SocialLink from '@/components/ui/SocialLink';
import { validateContactForm } from '@/lib/public-rules';
import { CONTACT, SOCIALS } from '@/data/site';

const SUBJECTS = ['General enquiry', 'Volunteer with us', 'Hospital partnership', 'Report an issue'];

const EMPTY = { name: '', email: '', subject: SUBJECTS[0], message: '' };

/** Line icons (stroke = currentColor) for the info rows and the hotline. */
const INFO_ICONS = {
  location: <path d="M12 21s-6.5-5.4-6.5-10.2a6.5 6.5 0 0 1 13 0C18.5 15.6 12 21 12 21Zm0-8.2a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8Z" />,
  email: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="1.5" />
      <path d="m4.5 7 7.5 5.5L19.5 7" />
    </>
  ),
  hours: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  phone: (
    <path d="M6.2 3.8h3l1.5 4-2 1.4a12.5 12.5 0 0 0 6.1 6.1l1.4-2 4 1.5v3a1.7 1.7 0 0 1-1.9 1.7A16.8 16.8 0 0 1 4.5 5.7a1.7 1.7 0 0 1 1.7-1.9Z" />
  ),
};

function InfoRow({ icon, label, children }) {
  return (
    <li className="flex items-start gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          className="h-[18px] w-[18px]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {INFO_ICONS[icon]}
        </svg>
      </span>
      <span className="text-sm">
        <span className="block font-semibold">{label}</span>
        <span className="text-white/70">{children}</span>
      </span>
    </li>
  );
}

export default function ContactSection() {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [sent, setSent] = useState(false);

  function setField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
    setSent(false);
  }

  function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = validateContactForm(form);
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;
    setSent(true);
    setForm(EMPTY);
  }

  return (
    <section className="bg-base-200 py-14 md:py-20" aria-labelledby="contact-heading" id="contact">
      <div className="mx-auto max-w-6xl px-4">
        <div className="max-w-2xl">
          <span className="text-sm font-semibold uppercase tracking-widest text-primary">Contact</span>
          <h2 id="contact-heading" className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
            Talk to the LifeDrop team
          </h2>
          <p className="mt-3 text-base-content/70">
            Questions about donating, hosting a camp or partnering with us? Send a message — we
            reply within one business day.
          </p>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          {/* Form */}
          <form
            onSubmit={handleSubmit}
            noValidate
            className="rounded-2xl border border-base-300 bg-base-100 p-6 shadow-sm md:p-8"
            data-testid="contact-form"
          >
            {sent && (
              <div className="mb-5" data-testid="contact-success">
                <Alert tone="success" title="Message received">
                  Thanks for reaching out — we&apos;ll get back to you within one business day.
                </Alert>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Your name" htmlFor="contact-name" required error={errors.name}>
                {(props) => (
                  <input
                    {...props}
                    type="text"
                    className="input input-bordered w-full"
                    placeholder="Ayesha Rahman"
                    value={form.name}
                    onChange={(event) => setField('name', event.target.value)}
                  />
                )}
              </FormField>
              <FormField label="Email" htmlFor="contact-email" required error={errors.email}>
                {(props) => (
                  <input
                    {...props}
                    type="email"
                    className="input input-bordered w-full"
                    placeholder="you@example.com"
                    value={form.email}
                    onChange={(event) => setField('email', event.target.value)}
                  />
                )}
              </FormField>
            </div>

            <FormField label="Subject" htmlFor="contact-subject" className="mt-1">
              {(props) => (
                <select
                  {...props}
                  className="select select-bordered w-full"
                  value={form.subject}
                  onChange={(event) => setField('subject', event.target.value)}
                >
                  {SUBJECTS.map((subject) => (
                    <option key={subject}>{subject}</option>
                  ))}
                </select>
              )}
            </FormField>

            <FormField label="Message" htmlFor="contact-message" required error={errors.message} className="mt-1">
              {(props) => (
                <textarea
                  {...props}
                  rows={5}
                  className="textarea textarea-bordered w-full"
                  placeholder="Tell us how we can help…"
                  value={form.message}
                  onChange={(event) => setField('message', event.target.value)}
                />
              )}
            </FormField>

            <div className="mt-4">
              <Button type="submit" data-testid="contact-submit">
                Send message
              </Button>
            </div>
          </form>

          {/* Info */}
          <div className="rounded-2xl bg-ink p-6 text-ink-content shadow-sm md:p-8">
            <h3 className="text-xl font-bold">Reach us directly</h3>
            <p className="mt-2 text-sm text-white/60">
              For urgent blood needs call the hotline — dispatchers answer around the clock.
            </p>
            <a
              href={`tel:${CONTACT.phoneHref}`}
              className="btn btn-primary mt-4 rounded-full"
              data-testid="contact-hotline"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {INFO_ICONS.phone}
              </svg>
              {CONTACT.phone}
            </a>

            <ul className="mt-6 flex flex-col gap-4">
              <InfoRow icon="location" label="Head office">
                {CONTACT.address}
              </InfoRow>
              <InfoRow icon="email" label="Email">
                <a href={`mailto:${CONTACT.email}`} className="underline hover:text-white">
                  {CONTACT.email}
                </a>
              </InfoRow>
              <InfoRow icon="hours" label="Office hours">
                {CONTACT.hours}
              </InfoRow>
            </ul>

            <div className="mt-6 flex gap-2 border-t border-white/10 pt-5">
              {SOCIALS.map((social) => (
                <SocialLink
                  key={social.label}
                  label={social.label}
                  href={social.href}
                  className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white/80 transition hover:bg-primary hover:text-white"
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
