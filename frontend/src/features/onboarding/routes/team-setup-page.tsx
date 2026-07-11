import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useFieldArray, useForm } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import {
  getOnboardingBootstrap,
  submitTeamSetup,
} from '@/features/onboarding/api/onboarding-api';
import { getApiErrorMessage } from '@/lib/errors/api-error';

const rowSchema = z.object({
  firstName: z.string().min(1, 'First name is required.'),
  lastName: z.string().min(1, 'Last name is required.'),
  email: z.string().email('Enter a valid email address.'),
  roleIds: z
    .array(z.string())
    .refine((values) => values.some((value) => value.trim().length > 0), {
      message: 'Select at least one role.',
    }),
  tempPassword: z.string().optional(),
});

const schema = z.object({
  users: z.array(rowSchema).min(1, 'Add at least one team member.'),
});

type FormValues = z.infer<typeof schema>;

const emptyUser = {
  firstName: '',
  lastName: '',
  email: '',
  roleIds: [],
  tempPassword: '',
};

export function TeamSetupPage() {
  const navigate = useNavigate();
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['onboarding-bootstrap'],
    queryFn: getOnboardingBootstrap,
  });

  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      users: [emptyUser],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'users',
  });
  const availableRoles = data?.roles ?? [];

  return (
    <div className="page-grid onboarding-page">
      <div className="page-header onboarding-page-header">
        <div className="stack-tight">
          <span className="badge badge-neutral">Step 2 of 2</span>
          <h1 className="section-title">Set up your first team</h1>
          <p className="section-copy">
            Invite the first users, assign their roles, and finish the initial workspace
            rollout.
          </p>
        </div>

        <div className="inline-actions">
          <Button variant="secondary" onClick={() => navigate('/dashboard')}>
            Skip for now
          </Button>
          <Button variant="ghost" onClick={() => append({ ...emptyUser })}>
            Add member
          </Button>
        </div>
      </div>

      <div className="onboarding-page-grid onboarding-page-grid-wide">
        <Card className="onboarding-info-card">
          <div className="stack">
            <div className="stats-grid compact-stats onboarding-mini-grid">
              <div className="metric-tile onboarding-metric-tile">
                <span className="metric-label">Members in form</span>
                <strong className="metric-value onboarding-summary-value">
                  {fields.length}
                </strong>
              </div>
              <div className="metric-tile onboarding-metric-tile">
                <span className="metric-label">Available roles</span>
                <strong className="metric-value onboarding-summary-value">
                  {availableRoles.length}
                </strong>
              </div>
              <div className="metric-tile onboarding-metric-tile">
                <span className="metric-label">First login</span>
                <strong className="metric-value onboarding-summary-value">Required</strong>
              </div>
            </div>

            <div className="stack-tight">
              <h2 className="card-title">Role catalog</h2>
              <p className="card-copy">
                These roles are loaded from the onboarding bootstrap endpoint and become
                the starting permission model for your workspace.
              </p>
            </div>

            <div className="onboarding-role-list">
              {availableRoles.map((role) => (
                <div key={role.id} className="onboarding-role-pill">
                  <strong>{role.name}</strong>
                  <span>{role.description ?? 'Default workspace role'}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <form
          className="page-grid"
          onSubmit={handleSubmit(async (values) => {
            try {
              const result = await submitTeamSetup({
                users: values.users.map((user) => ({
                  ...user,
                  roleIds: user.roleIds.filter((roleId) => roleId.trim().length > 0),
                  firstLoginRequired: true,
                  status: 'active',
                })),
              });

              setSubmitMessage(
                `Created ${result.summary.created} users, failed ${result.summary.failed}.`,
              );
              navigate('/dashboard', { replace: true });
            } catch (error) {
              setError('root', {
                message: getApiErrorMessage(error, 'Team setup could not be saved.'),
              });
            }
          })}
        >
          <Card className="onboarding-form-card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Team members</h2>
                <p className="card-copy">
                  Add one or more users. Each new account will be created as active and
                  forced to complete first login setup.
                </p>
              </div>
            </div>

            {isLoading ? (
              <div className="loading-block">
                <Spinner />
              </div>
            ) : (
              <div className="onboarding-member-list">
                {fields.map((field, index) => (
                  <div key={field.id} className="card team-member-card stack">
                    <div className="card-header">
                      <div>
                        <h3 className="card-title">Member {index + 1}</h3>
                        <p className="card-copy">
                          Define identity, login credentials, and the primary role.
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => remove(index)}
                        disabled={fields.length === 1}
                      >
                        Remove
                      </Button>
                    </div>

                    <div className="form-grid">
                      <label className="form-row">
                        <span>First name</span>
                        <Input {...register(`users.${index}.firstName`)} />
                        {errors.users?.[index]?.firstName ? (
                          <span className="error-text">
                            {errors.users[index]?.firstName?.message}
                          </span>
                        ) : null}
                      </label>

                      <label className="form-row">
                        <span>Last name</span>
                        <Input {...register(`users.${index}.lastName`)} />
                        {errors.users?.[index]?.lastName ? (
                          <span className="error-text">
                            {errors.users[index]?.lastName?.message}
                          </span>
                        ) : null}
                      </label>
                    </div>

                    <div className="form-grid">
                      <label className="form-row">
                        <span>Email</span>
                        <Input type="email" {...register(`users.${index}.email`)} />
                        {errors.users?.[index]?.email ? (
                          <span className="error-text">
                            {errors.users[index]?.email?.message}
                          </span>
                        ) : null}
                      </label>

                      <label className="form-row">
                        <span>Temporary password</span>
                        <Input {...register(`users.${index}.tempPassword`)} />
                      </label>
                    </div>

                    <label className="form-row">
                      <span>Primary role</span>
                      <select className="input" {...register(`users.${index}.roleIds.0`)}>
                        <option value="">Select role</option>
                        {availableRoles.map((role) => (
                          <option key={role.id} value={role.id}>
                            {role.name}
                          </option>
                        ))}
                      </select>
                      {errors.users?.[index]?.roleIds ? (
                        <span className="error-text">
                          {errors.users[index]?.roleIds?.message}
                        </span>
                      ) : null}
                    </label>
                  </div>
                ))}
              </div>
            )}

            {errors.root?.message ? <div className="error-text">{errors.root.message}</div> : null}
            {submitMessage ? <div className="helper-text">{submitMessage}</div> : null}

            <div className="inline-actions">
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? <Spinner /> : 'Create users'}
              </Button>
            </div>
          </Card>
        </form>
      </div>
    </div>
  );
}
