'use client';

/**
 * /dashboard/profile — view / edit the authenticated user's profile.
 *
 * States:
 *   loading → spinner while GET /api/v1/users/me is in flight
 *   error   → alert with a Retry button (server down, 401, 403, …)
 *   ready   → ProfileHeader + ProfileForm (disabled form by default;
 *             Edit → Save/Cancel; save shows saving/success/error inside)
 */
import Link from 'next/link';
import { useProfile } from '@/lib/use-profile';
import ProfileForm from '@/components/profile/ProfileForm';
import ProfileHeader from '@/components/profile/ProfileHeader';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Spinner from '@/components/ui/Spinner';

export default function ProfilePage() {
  const { profile, loading, error, reload, save } = useProfile();

  if (loading && !profile) {
    return (
      <div data-testid="profile-loading">
        <Spinner label="Loading your profile…" block />
      </div>
    );
  }

  if (error && !profile) {
    return (
      <div className="max-w-lg mx-auto" data-testid="profile-error">
        <Alert tone="error" title="Could not load your profile">
          {error}
        </Alert>
        <div className="mt-4 flex justify-center gap-3">
          <Button onClick={reload}>Try again</Button>
          <Link href="/" className="btn btn-ghost">
            Back home
          </Link>
        </div>
      </div>
    );
  }

  if (!profile) return null;

  return (
    <div className="flex flex-col gap-6" data-testid="profile-page">
      <div>
        <h2 className="text-lg font-semibold text-base-content/70">My profile</h2>
        <p className="text-sm text-base-content/60">
          Your personal information used for blood donation matching.
        </p>
      </div>

      <div className="card bg-base-100 shadow">
        <div className="card-body gap-6">
          <ProfileHeader profile={profile} />
          <div className="divider m-0" />
          <ProfileForm profile={profile} onSave={save} />
        </div>
      </div>
    </div>
  );
}
