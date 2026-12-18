'use client';

/**
 * Profile header — avatar, name, email and the identity badges
 * (role, status, blood group). Reusable anywhere a user is introduced.
 */
import Avatar from '@/components/ui/Avatar';

const ROLE_LABEL = { admin: 'Admin', volunteer: 'Volunteer', donor: 'Donor' };

export default function ProfileHeader({ profile }) {
  if (!profile) return null;

  return (
    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
      <Avatar src={profile.image} name={profile.name} size="lg" />
      <div className="text-center sm:text-left flex-1">
        <h1 className="text-2xl font-bold" data-testid="profile-name">
          {profile.name}
        </h1>
        <p className="text-base-content/70" data-testid="profile-email">
          {profile.email}
        </p>
        <div className="flex flex-wrap gap-2 justify-center sm:justify-start mt-3">
          <span className="badge badge-primary">{ROLE_LABEL[profile.role] || profile.role}</span>
          <span className={`badge ${profile.status === 'blocked' ? 'badge-error' : 'badge-success'}`}>
            {profile.status === 'blocked' ? 'Blocked' : 'Active'}
          </span>
          {profile.bloodGroup && <span className="badge badge-outline">{profile.bloodGroup}</span>}
          {profile.district && <span className="badge badge-ghost">{profile.district}</span>}
        </div>
      </div>
    </div>
  );
}
