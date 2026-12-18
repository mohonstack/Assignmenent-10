import Link from 'next/link';

/** Public landing page — entry point to login / register / dashboard. */
export default function HomePage() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-6 px-4">
      <div className="text-center max-w-xl">
        <div className="text-6xl mb-4" aria-hidden="true">
          🩸
        </div>
        <h1 className="text-4xl font-bold text-primary">Blood Donation Management</h1>
        <p className="mt-3 text-base-content/70">
          Search for donors, create blood donation requests and help save lives — a unit of blood can
          save up to three lives.
        </p>
      </div>
      <div className="flex flex-wrap gap-3 justify-center">
        <Link href="/login" className="btn btn-primary">
          Sign in
        </Link>
        <Link href="/register" className="btn btn-outline">
          Create account
        </Link>
        <Link href="/dashboard/profile" className="btn btn-ghost">
          My profile
        </Link>
      </div>
    </main>
  );
}
