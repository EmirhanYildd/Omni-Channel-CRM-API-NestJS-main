import { useEffect, useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/app/page-header';
import {
  changePassword,
  switchCompany,
  updateProfile,
} from '@/features/auth/api/auth-api';
import { useAuth } from '@/lib/auth/auth-context';
import { getApiErrorMessage } from '@/lib/errors/api-error';

export function ProfilePage() {
  const { session, setSession, refreshSession } = useAuth();
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);

  const [profileForm, setProfileForm] = useState({
    firstName: session?.user.firstName ?? '',
    lastName: session?.user.lastName ?? '',
    phone: session?.user.phone ?? '',
    title: session?.user.title ?? '',
    department: session?.user.department ?? '',
  });

  useEffect(() => {
    setProfileForm({
      firstName: session?.user.firstName ?? '',
      lastName: session?.user.lastName ?? '',
      phone: session?.user.phone ?? '',
      title: session?.user.title ?? '',
      department: session?.user.department ?? '',
    });
  }, [session?.user]);

  const activeCompanyId = session?.company?.id ?? '';

  const memberships = useMemo(() => session?.memberships ?? [], [session?.memberships]);

  const updateProfileMutation = useMutation({
    mutationFn: updateProfile,
    onSuccess: async (user) => {
      if (!session) {
        return;
      }

      setSession({ ...session, user });
      setProfileMessage('Profile updated successfully.');
    },
    onError: (error) => {
      setProfileMessage(getApiErrorMessage(error, 'Profile update failed.'));
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: changePassword,
    onSuccess: () => {
      setPasswordMessage('Password updated successfully.');
    },
    onError: (error) => {
      setPasswordMessage(getApiErrorMessage(error, 'Password update failed.'));
    },
  });

  const switchCompanyMutation = useMutation({
    mutationFn: switchCompany,
    onSuccess: async (payload) => {
      if (!session) {
        return;
      }

      setSession({
        ...session,
        accessToken: payload.accessToken,
        company: payload.company,
        user: {
          ...session.user,
          activeCompanyId: payload.company.id,
        },
      });

      await refreshSession();
    },
  });

  if (!session) {
    return null;
  }

  return (
    <div className="page-grid">
      <PageHeader
        title="Profile"
        description="Manage personal profile, password, and active workspace context."
      />

      <div className="page-grid page-grid-2">
        <Card>
          <div className="card-header">
            <div>
              <h2 className="card-title">Profile details</h2>
              <p className="card-copy">This form writes directly to /auth/me/profile.</p>
            </div>
          </div>

          <form
            className="form-stack"
            onSubmit={(event) => {
              event.preventDefault();
              setProfileMessage(null);
              updateProfileMutation.mutate(profileForm);
            }}
          >
            <div className="form-grid">
              <label className="form-row">
                <span>First name</span>
                <Input
                  value={profileForm.firstName}
                  onChange={(event) =>
                    setProfileForm((current) => ({
                      ...current,
                      firstName: event.target.value,
                    }))
                  }
                />
              </label>

              <label className="form-row">
                <span>Last name</span>
                <Input
                  value={profileForm.lastName}
                  onChange={(event) =>
                    setProfileForm((current) => ({
                      ...current,
                      lastName: event.target.value,
                    }))
                  }
                />
              </label>
            </div>

            <div className="form-grid">
              <label className="form-row">
                <span>Phone</span>
                <Input
                  value={profileForm.phone}
                  onChange={(event) =>
                    setProfileForm((current) => ({
                      ...current,
                      phone: event.target.value,
                    }))
                  }
                />
              </label>

              <label className="form-row">
                <span>Title</span>
                <Input
                  value={profileForm.title}
                  onChange={(event) =>
                    setProfileForm((current) => ({
                      ...current,
                      title: event.target.value,
                    }))
                  }
                />
              </label>
            </div>

            <label className="form-row">
              <span>Department</span>
              <Input
                value={profileForm.department}
                onChange={(event) =>
                  setProfileForm((current) => ({
                    ...current,
                    department: event.target.value,
                  }))
                }
              />
            </label>

            {profileMessage ? <div className="helper-text">{profileMessage}</div> : null}

            <Button type="submit" disabled={updateProfileMutation.isPending}>
              Save profile
            </Button>
          </form>
        </Card>

        <Card>
          <div className="card-header">
            <div>
              <h2 className="card-title">Change password</h2>
              <p className="card-copy">Password policy is enforced by the backend service.</p>
            </div>
          </div>

          <form
            className="form-stack"
            onSubmit={(event) => {
              event.preventDefault();
              setPasswordMessage(null);
              const form = new FormData(event.currentTarget);
              changePasswordMutation.mutate({
                currentPassword: String(form.get('currentPassword') ?? ''),
                newPassword: String(form.get('newPassword') ?? ''),
              });
              event.currentTarget.reset();
            }}
          >
            <label className="form-row">
              <span>Current password</span>
              <Input name="currentPassword" type="password" />
            </label>

            <label className="form-row">
              <span>New password</span>
              <Input name="newPassword" type="password" />
            </label>

            {passwordMessage ? <div className="helper-text">{passwordMessage}</div> : null}

            <Button type="submit" disabled={changePasswordMutation.isPending}>
              Update password
            </Button>
          </form>
        </Card>
      </div>

      <Card>
        <div className="card-header">
          <div>
            <h2 className="card-title">Workspace access</h2>
            <p className="card-copy">Switch the active company and refresh the JWT context.</p>
          </div>
        </div>

        {memberships.length > 1 ? (
          <label className="form-row">
            <span>Active workspace</span>
            <select
              className="input"
              value={activeCompanyId}
              onChange={(event) => {
                const companyId = event.target.value;
                if (!companyId || companyId === activeCompanyId) {
                  return;
                }

                switchCompanyMutation.mutate({ companyId });
              }}
            >
              {memberships.map((membership) => (
                <option key={membership.id} value={membership.company.id}>
                  {membership.company.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="empty-state">
            The current user only has one workspace membership.
          </div>
        )}
      </Card>
    </div>
  );
}
