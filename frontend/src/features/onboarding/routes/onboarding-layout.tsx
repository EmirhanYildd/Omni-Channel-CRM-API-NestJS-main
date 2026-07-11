import { Outlet, useLocation } from 'react-router-dom';
import { LogoMarkIcon } from '@/components/ui/icons';
import { useAuth } from '@/lib/auth/auth-context';
import { env } from '@/lib/env/env';

const onboardingSteps = [
  {
    key: 'company',
    path: '/onboarding/company',
    label: 'Create workspace',
    description: 'Set the company name, industry, and core workspace details.',
  },
  {
    key: 'team',
    path: '/onboarding/team',
    label: 'Set up team',
    description: 'Invite your first users and define their roles.',
  },
];

export function OnboardingLayout() {
  const location = useLocation();
  const { session } = useAuth();
  const currentStepIndex = onboardingSteps.findIndex((step) =>
    location.pathname.startsWith(step.path),
  );
  const firstName = session?.user.firstName ?? session?.user.fullName ?? 'there';
  const workspaceName = session?.company?.name ?? 'New workspace';

  return (
    <div className="onboarding-screen">
      <div className="onboarding-layout">
        <aside className="onboarding-sidebar">
          <div className="stack">
            <div className="auth-brand">
              <div className="workspace-logo">
                <LogoMarkIcon className="workspace-logo-mark" />
              </div>
              <div>
                <p className="sidebar-title auth-brand-title">{env.appName}</p>
                <p className="sidebar-copy sidebar-copy-dark">
                  Guided workspace activation
                </p>
              </div>
            </div>

            <div className="stack-tight">
              <span className="sidebar-kicker">Onboarding flow</span>
              <h1 className="sidebar-title onboarding-title">
                Welcome, {firstName}. Let&apos;s make the workspace usable.
              </h1>
              <p className="section-copy onboarding-copy">
                These first two steps get the tenant ready for daily CRM work without
                dropping the user into a raw admin screen.
              </p>
            </div>
          </div>

          <div className="onboarding-step-list">
            {onboardingSteps.map((step, index) => {
              const isActive = currentStepIndex === index;
              const isComplete = currentStepIndex > index;

              return (
                <div
                  key={step.key}
                  className={`onboarding-step${isActive ? ' onboarding-step-active' : ''}${
                    isComplete ? ' onboarding-step-complete' : ''
                  }`}
                >
                  <span className="onboarding-step-index">0{index + 1}</span>
                  <div className="stack-tight">
                    <p className="onboarding-step-title">{step.label}</p>
                    <p className="onboarding-step-copy">{step.description}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="onboarding-tip-card">
            <span className="metric-label">Current context</span>
            <strong className="metric-value onboarding-context-value">{workspaceName}</strong>
            <p className="helper-text onboarding-context-copy">
              Active user: {session?.user.fullName ?? 'Workspace owner'}
            </p>
          </div>
        </aside>

        <section className="onboarding-content-shell">
          <div key={location.key} className="route-transition-shell onboarding-content-card">
            <Outlet />
          </div>
        </section>
      </div>
    </div>
  );
}
