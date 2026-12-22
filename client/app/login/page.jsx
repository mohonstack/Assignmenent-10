'use client';

/**
 * Sign-in page — uses the existing auth system
 * (POST /api/v1/auth/login via useAuth().login).
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/lib/auth';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import FormField from '@/components/ui/FormField';
import LogoMark from '@/components/layout/LogoMark';
import { SITE_NAME, SITE_TAGLINE } from '@/data/site';

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Email and password are required');
      return;
    }
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      // Optional ?next=/path redirect (e.g. the donation request detail
      // page's sign-in CTA). Read from window.location — no useSearchParams,
      // so no Suspense boundary is needed at build time. Only same-site
      // absolute paths are allowed (never //host or scheme URLs).
      // Default landing after sign-in: the home page (not the profile).
      const next = new URLSearchParams(window.location.search).get('next');
      const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
      router.replace(safeNext);
    } catch (err) {
      setError(err?.message || 'Sign in failed');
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
      <div className="card w-full max-w-md bg-base-100 shadow-xl">
        <div className="card-body gap-4">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-primary">Welcome back</h1>
            <p className="text-sm text-base-content/70">Sign in to your blood donation account</p>
          </div>

          {error && (
            <Alert tone="error" onDismiss={() => setError(null)}>
              {error}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
            <FormField label="Email" htmlFor="login-email" required>
              {(p) => (
                <input
                  {...p}
                  type="email"
                  className="input input-bordered w-full"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              )}
            </FormField>

            <FormField label="Password" htmlFor="login-password" required>
              {(p) => (
                <input
                  {...p}
                  type="password"
                  className="input input-bordered w-full"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
              )}
            </FormField>

            <Button type="submit" loading={submitting} block>
              {submitting ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>

          <p className="text-center text-sm text-base-content/70">
            No account yet?{' '}
            <Link href="/register" className="link link-primary">
              Create one
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
