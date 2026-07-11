import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { createCompany } from '@/features/onboarding/api/onboarding-api';
import { useAuth } from '@/lib/auth/auth-context';
import { getApiErrorMessage } from '@/lib/errors/api-error';

const schema = z.object({
  name: z.string().min(2, 'Company name is required.'),
  phone: z.string().optional(),
  industry: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

export function CompanySetupPage() {
  const navigate = useNavigate();
  const { session, setSession, refreshSession } = useAuth();
  const firstName = session?.user.firstName ?? session?.user.fullName ?? 'there';
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      phone: '',
      industry: '',
    },
  });

  return (
    <div className="page-grid onboarding-page">
      <div className="stack-tight">
        <span className="badge badge-neutral">Step 1 of 2</span>
        <h1 className="section-title">Create workspace</h1>
        <p className="section-copy">
          Define the company shell that all CRM data, roles, and onboarding actions will
          live under.
        </p>
      </div>

      <div className="onboarding-page-grid">
        <form
          className="card onboarding-form-card form-stack"
          onSubmit={handleSubmit(async (values) => {
            if (!session) {
              setError('root', { message: 'No active session was found.' });
              return;
            }

            try {
              const result = await createCompany(values);

              setSession({
                ...session,
                accessToken: result.accessToken,
                company: result.company,
                user: {
                  ...session.user,
                  activeCompanyId: result.company.id,
                },
                onboarding: {
                  ...session.onboarding,
                  requiresCompanySetup: false,
                },
              });

              await refreshSession();
              navigate('/onboarding/team', { replace: true });
            } catch (error) {
              setError('root', {
                message: getApiErrorMessage(error, 'Workspace creation failed.'),
              });
            }
          })}
        >
          <div className="card-header">
            <div>
              <h2 className="card-title">Workspace details</h2>
              <p className="card-copy">
                This creates the first tenant record and refreshes your access token with
                the new workspace context.
              </p>
            </div>
          </div>

          <label className="form-row">
            <span>Company name</span>
            <Input placeholder="Northstar CRM" {...register('name')} />
            {errors.name ? <span className="error-text">{errors.name.message}</span> : null}
          </label>

          <div className="form-grid">
            <label className="form-row">
              <span>Phone</span>
              <Input placeholder="+90 555 000 00 00" {...register('phone')} />
            </label>

            <label className="form-row">
              <span>Industry</span>
              <Input placeholder="SaaS" {...register('industry')} />
            </label>
          </div>

          {errors.root?.message ? <div className="error-text">{errors.root.message}</div> : null}

          <Button type="submit" fullWidth disabled={isSubmitting}>
            {isSubmitting ? <Spinner /> : 'Create workspace'}
          </Button>
        </form>

        <Card className="onboarding-info-card">
          <div className="stack">
            <div className="stack-tight">
              <span className="metric-label">Workspace owner</span>
              <strong className="metric-value onboarding-summary-value">{firstName}</strong>
              <p className="card-copy">
                The first workspace becomes the control center for customers, deals,
                tasks, campaigns, and team access.
              </p>
            </div>

            <div className="onboarding-checklist">
              <div className="onboarding-checklist-item">
                <strong>Tenant context is created</strong>
                <p className="helper-text">
                  Every CRM record will be isolated under this workspace.
                </p>
              </div>
              <div className="onboarding-checklist-item">
                <strong>Default roles become usable</strong>
                <p className="helper-text">
                  The next step lets you assign those roles to the first team members.
                </p>
              </div>
              <div className="onboarding-checklist-item">
                <strong>Daily work modules unlock</strong>
                <p className="helper-text">
                  Dashboard, people, deals, communications, and reports will use this
                  company as the active tenant.
                </p>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
