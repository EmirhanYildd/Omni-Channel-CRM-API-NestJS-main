import { Outlet, useLocation } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { LogoMarkIcon } from '@/components/ui/icons';
import { env } from '@/lib/env/env';

export function AuthLayout() {
  const location = useLocation();

  return (
    <div className="auth-screen">
      <div className="auth-layout">
        <section className="hero-panel">
          <div className="hero-brand-stack">
            <p className="sidebar-title auth-brand-title">{env.appName}</p>

            <div className="hero-logo-stage" aria-hidden="true">
              <div className="hero-glow hero-glow-primary" />
              <div className="hero-glow hero-glow-secondary" />
              <div className="hero-logo-orb">
                <div className="hero-logo-shell">
                  <LogoMarkIcon className="hero-logo-icon" />
                </div>
                <div className="hero-logo-badge hero-logo-badge-top" />
                <div className="hero-logo-badge hero-logo-badge-bottom" />
              </div>
              <div className="hero-grid-dots" />
            </div>
          </div>
        </section>

        <Card className="auth-card">
          <div key={location.key} className="route-transition-shell">
            <Outlet />
          </div>
        </Card>
      </div>
    </div>
  );
}
