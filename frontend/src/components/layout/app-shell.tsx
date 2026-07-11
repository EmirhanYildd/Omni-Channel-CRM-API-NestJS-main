import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type SVGProps,
} from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CommandPalette } from '@/components/app/command-palette';
import { Button } from '@/components/ui/button';
import {
  BellIcon,
  BuildingIcon,
  CampaignIcon,
  ChevronDownIcon,
  CommunicationIcon,
  DashboardIcon,
  DealIcon,
  LogoMarkIcon,
  PlusIcon,
  ReportsIcon,
  SearchIcon,
  SettingsIcon,
  ShieldIcon,
  TagIcon,
  TaskIcon,
  TargetIcon,
  TemplateIcon,
  UsersIcon,
  WorkflowIcon,
} from '@/components/ui/icons';
import { useAuth } from '@/lib/auth/auth-context';

type NavItemConfig = {
  to: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
};

const primaryNav: NavItemConfig[] = [
  { to: '/dashboard', label: 'Dashboard', icon: DashboardIcon },
  { to: '/people', label: 'People', icon: UsersIcon },
  { to: '/segments', label: 'Segments', icon: TargetIcon },
  { to: '/campaigns', label: 'Campaigns', icon: CampaignIcon },
  { to: '/deals', label: 'Deals', icon: DealIcon },
  { to: '/tasks', label: 'Tasks', icon: TaskIcon },
  { to: '/communications', label: 'Communications', icon: CommunicationIcon },
  { to: '/templates', label: 'Templates', icon: TemplateIcon },
  { to: '/workflows', label: 'Workflows', icon: WorkflowIcon },
  { to: '/reports', label: 'Reports', icon: ReportsIcon },
];

const secondaryNav: NavItemConfig[] = [
  { to: '/customers', label: 'Accounts', icon: BuildingIcon },
  { to: '/tags', label: 'Tags', icon: TagIcon },
  { to: '/search', label: 'Search', icon: SearchIcon },
];

const adminNav: NavItemConfig[] = [
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
  { to: '/system-admin/users', label: 'Users', icon: UsersIcon },
  { to: '/system-admin/roles', label: 'Roles', icon: ShieldIcon },
  { to: '/system-admin/audit-logs', label: 'Audit Logs', icon: ReportsIcon },
];

const quickCreateTargets = [
  { label: 'New person', to: '/people' },
  { label: 'New deal', to: '/deals' },
  { label: 'New task', to: '/tasks' },
  { label: 'New campaign', to: '/campaigns' },
];

function buildInitials(fullName: string | undefined) {
  if (!fullName) {
    return 'OC';
  }

  return fullName
    .split(' ')
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function AppShell() {
  const { session, clearSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const quickCreateRef = useRef<HTMLDivElement | null>(null);

  const roleNames = session?.roles.map((role) => role.name) ?? [];
  const showAdmin = roleNames.some((name) => /admin|owner|manager/i.test(name));
  const initials = useMemo(
    () => buildInitials(session?.user.fullName),
    [session?.user.fullName],
  );

  useEffect(() => {
    setCreateMenuOpen(false);
    setCommandOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen(true);
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (!createMenuOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!quickCreateRef.current?.contains(event.target as Node)) {
        setCreateMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setCreateMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [createMenuOpen]);

  return (
    <div className="app-shell app-shell-dark">
      <aside className="sidebar sidebar-dark">
        <div className="sidebar-brand sidebar-brand-dark">
          <div className="workspace-logo">
            <LogoMarkIcon className="workspace-logo-mark" />
          </div>
          <div>
            <h1 className="sidebar-title">{session?.company?.name ?? 'OmniCRM'}</h1>
            <p className="sidebar-copy sidebar-copy-dark">CRM Platform</p>
          </div>
        </div>

        <NavSection title="Navigation" items={primaryNav} />
        <NavSection title="Workspace" items={secondaryNav} />
        {showAdmin ? <NavSection title="Admin" items={adminNav} /> : null}

        <div className="sidebar-footer">
          <div className="avatar-chip avatar-chip-large">{initials}</div>
          <div>
            <p className="sidebar-user-name">{session?.user.fullName ?? 'Workspace User'}</p>
            <p className="sidebar-user-role">{roleNames[0] ?? 'Workspace member'}</p>
          </div>
        </div>
      </aside>

      <div className="main-panel">
        <header className="topbar topbar-light">
          <button
            type="button"
            className="chrome-search"
            onClick={() => setCommandOpen(true)}
          >
            <SearchIcon className="chrome-search-icon" />
            <span className="chrome-search-input">Search people, deals, accounts...</span>
            <span className="chrome-search-hint">Ctrl K</span>
          </button>

          <div className="topbar-right">
            <div className="quick-create" ref={quickCreateRef}>
              <Button
                onClick={() => setCreateMenuOpen((current) => !current)}
                className="btn-create"
              >
                <PlusIcon className="button-icon" />
                <span className="quick-create-label">Create</span>
                <ChevronDownIcon className="button-icon quick-create-caret" />
              </Button>
              {createMenuOpen ? (
                <div className="quick-create-menu">
                  {quickCreateTargets.map((item) => (
                    <button
                      key={item.to}
                      type="button"
                      className="quick-create-item"
                      onClick={() => {
                        setCreateMenuOpen(false);
                        navigate(item.to);
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <button
              type="button"
              className="topbar-icon-button topbar-notification"
              onClick={() => navigate('/communications')}
              aria-label="Open communications"
            >
              <BellIcon className="button-icon" />
              <span className="topbar-notification-badge">3</span>
            </button>
            <button
              type="button"
              className="topbar-avatar"
              onClick={() => navigate('/profile')}
              title={location.pathname}
            >
              {initials}
            </button>
            <Button
              variant="ghost"
              onClick={() => {
                clearSession();
                navigate('/login', { replace: true });
              }}
            >
              Logout
            </Button>
          </div>
        </header>

        <main className="app-content app-content-light">
          <div key={location.key} className="route-transition-shell">
            <Outlet />
          </div>
        </main>
      </div>

      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />
    </div>
  );
}

function NavSection({
  title,
  items,
}: {
  title: string;
  items: NavItemConfig[];
}) {
  return (
    <>
      <div className="nav-caption nav-caption-spaced">{title}</div>
      <div className="nav-stack">
        {items.map((item) => (
          <NavItem key={item.to} item={item} />
        ))}
      </div>
    </>
  );
}

function NavItem({ item }: { item: NavItemConfig }) {
  const Icon = item.icon;

  return (
    <NavLink
      to={item.to}
      className={({ isActive }) =>
        `nav-link nav-link-dark${isActive ? ' nav-link-active-dark' : ''}`
      }
    >
      <span className="nav-link-icon">
        <Icon className="nav-link-icon-svg" />
      </span>
      <span>{item.label}</span>
    </NavLink>
  );
}
