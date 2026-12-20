'use client';

/**
 * Registration page — uses the existing auth system
 * (POST /api/v1/auth/register via useAuth().register). New accounts are
 * created as role=donor, status=active by the server regardless of input.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BLOOD_GROUPS } from '@/lib/constants';
import { useAuth } from '@/lib/auth';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import FormField from '@/components/ui/FormField';
import LogoMark from '@/components/layout/LogoMark';
import { SITE_NAME, SITE_TAGLINE } from '@/data/site';

const INITIAL = {
  name: '',
  email: '',
  password: '',
  bloodGroup: '',
  district: '',
  upazila: '',
};

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();

  const [form, setForm] = useState(INITIAL);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  function setField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function validate() {
    const errs = {};
    if (form.name.trim().length < 2) errs.name = 'Name must be at least 2 characters';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = 'Enter a valid email address';
    if (form.password.length < 8) errs.password = 'Password must be at least 8 characters';
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
      };
      if (form.bloodGroup) payload.bloodGroup = form.bloodGroup;
      if (form.district.trim()) payload.district = form.district.trim();
      if (form.upazila.trim()) payload.upazila = form.upazila.trim();

      await register(payload);
      router.replace('/dashboard/profile');
    } catch (err) {
      const details = Array.isArray(err?.errors) && err.errors.length > 0 ? err.errors : null;
      setError(details ? `${err.message}: ${details.join(', ')}` : err?.message || 'Registration failed');
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-base-200 px-4 py-10">
      <Link href="/" className="flex items-center gap-2.5" aria-label="LifeDrop home">
        <LogoMark className="h-11 w-11" />
        <span className="flex flex-col leading-none">
          <span className="text-xl font-extrabold tracking-tight text-primary">{SITE_NAME}</span>
          <span className="text-[10px] font-medium uppercase tracking-widest text-base-content/50">
            {SITE_TAGLINE}
          </span>
        </span>
      </Link>
      <div className="card w-full max-w-lg bg-base-100 shadow-xl">
        <div className="card-body gap-4">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-primary">Create your account</h1>
            <p className="text-sm text-base-content/70">Join as a donor — you can edit your profile later</p>
          </div>

          {error && (
            <Alert tone="error" onDismiss={() => setError(null)}>
              {error}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
            <FormField label="Full name" htmlFor="reg-name" required error={fieldErrors.name}>
              {(p) => (
                <input
                  {...p}
                  type="text"
                  className="input input-bordered w-full"
                  value={form.name}
                  onChange={(e) => setField('name', e.target.value)}
                  placeholder="Your full name"
                  autoComplete="name"
                />
              )}
            </FormField>

            <FormField label="Email" htmlFor="reg-email" required error={fieldErrors.email}>
              {(p) => (
                <input
                  {...p}
                  type="email"
                  className="input input-bordered w-full"
                  value={form.email}
                  onChange={(e) => setField('email', e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              )}
            </FormField>

            <FormField
              label="Password"
              htmlFor="reg-password"
              required
              hint="At least 8 characters"
              error={fieldErrors.password}
            >
              {(p) => (
                <input
                  {...p}
                  type="password"
                  className="input input-bordered w-full"
                  value={form.password}
                  onChange={(e) => setField('password', e.target.value)}
                  placeholder="••••••••"
                  autoComplete="new-password"
                />
              )}
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField label="Blood group" htmlFor="reg-blood-group">
                {(p) => (
                  <select
                    {...p}
                    className="select select-bordered w-full"
                    value={form.bloodGroup}
                    onChange={(e) => setField('bloodGroup', e.target.value)}
                  >
                    <option value="">Not specified</option>
                    {BLOOD_GROUPS.map((group) => (
                      <option key={group} value={group}>
                        {group}
                      </option>
                    ))}
                  </select>
                )}
              </FormField>

              <FormField label="District" htmlFor="reg-district">
                {(p) => (
                  <input
                    {...p}
                    type="text"
                    className="input input-bordered w-full"
                    value={form.district}
                    onChange={(e) => setField('district', e.target.value)}
                    placeholder="e.g. Dhaka"
                  />
                )}
              </FormField>

              <FormField label="Upazila" htmlFor="reg-upazila">
                {(p) => (
                  <input
                    {...p}
                    type="text"
                    className="input input-bordered w-full"
                    value={form.upazila}
                    onChange={(e) => setField('upazila', e.target.value)}
                    placeholder="e.g. Mirpur"
                  />
                )}
              </FormField>
            </div>

            <Button type="submit" loading={submitting} block>
              {submitting ? 'Creating account…' : 'Create account'}
            </Button>
          </form>

          <p className="text-center text-sm text-base-content/70">
            Already registered?{' '}
            <Link href="/login" className="link link-primary">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
