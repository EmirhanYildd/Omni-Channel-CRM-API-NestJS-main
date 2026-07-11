import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

function IconBase({ children, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function LogoMarkIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="4" y="5" width="16" height="16" rx="3" />
      <path d="M8 17V9" />
      <path d="M12 17V7" />
      <path d="M16 17v-4" />
      <path d="M7 17h10" />
    </IconBase>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </IconBase>
  );
}

export function BellIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M15 17H5.5a1 1 0 0 1-.8-1.6L6 13.5V10a6 6 0 1 1 12 0v3.5l1.3 1.9a1 1 0 0 1-.8 1.6H18" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </IconBase>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m6 9 6 6 6-6" />
    </IconBase>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </IconBase>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m5 13 4 4L19 7" />
    </IconBase>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="m6 6 12 12" />
      <path d="M18 6 6 18" />
    </IconBase>
  );
}

export function MoreHorizontalIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="6" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="18" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </IconBase>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </IconBase>
  );
}

export function DashboardIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="11" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="18" width="7" height="3" rx="1.5" />
    </IconBase>
  );
}

export function UsersIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="9" cy="9" r="3" />
      <circle cx="17" cy="10" r="2.5" />
      <path d="M4.5 19a4.5 4.5 0 0 1 9 0" />
      <path d="M14 18.5a3.5 3.5 0 0 1 6 0" />
    </IconBase>
  );
}

export function TargetIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r="1.5" />
    </IconBase>
  );
}

export function CampaignIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4 11v2" />
      <path d="M6 9.5v5l8 3V6.5l-8 3Z" />
      <path d="M14 8.5h2.5a3.5 3.5 0 1 1 0 7H14" />
      <path d="m6.5 14.5 1.2 4h2.1l-1.4-3.4" />
    </IconBase>
  );
}

export function DealIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M8 7V5.5A1.5 1.5 0 0 1 9.5 4h5A1.5 1.5 0 0 1 16 5.5V7" />
      <rect x="4" y="7" width="16" height="12" rx="2" />
      <path d="M4 12h16" />
      <path d="M10 12v2h4v-2" />
    </IconBase>
  );
}

export function TaskIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="m8 12 2.5 2.5L16 9" />
    </IconBase>
  );
}

export function CommunicationIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M6 8.5A2.5 2.5 0 0 1 8.5 6h7A2.5 2.5 0 0 1 18 8.5v5A2.5 2.5 0 0 1 15.5 16H10l-4 3v-3.5A2.5 2.5 0 0 1 4 13V8.5A2.5 2.5 0 0 1 6.5 6" />
    </IconBase>
  );
}

export function TemplateIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M7 4h7l5 5v11a1 1 0 0 1-1 1H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
      <path d="M14 4v5h5" />
      <path d="M9 13h6" />
      <path d="M9 17h6" />
    </IconBase>
  );
}

export function WorkflowIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="18" cy="7" r="2.5" />
      <circle cx="12" cy="18" r="2.5" />
      <path d="M8.3 7.2 15.6 6.4" />
      <path d="m7.7 8.3 2.9 6.2" />
      <path d="m16.8 9.3-3 6" />
    </IconBase>
  );
}

export function ReportsIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M5 19V8" />
      <path d="M10 19V5" />
      <path d="M15 19v-8" />
      <path d="M20 19v-4" />
      <path d="M4 19h17" />
    </IconBase>
  );
}

export function SettingsIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="3.2" />
      <path d="m19.4 15 1.1 1.9-1.9 1.9-1.9-1.1a7.7 7.7 0 0 1-2 .8l-.5 2.1h-2.7l-.5-2.1a7.7 7.7 0 0 1-2-.8l-1.9 1.1-1.9-1.9L4.6 15a7.7 7.7 0 0 1-.8-2L1.7 12V9.3l2.1-.5a7.7 7.7 0 0 1 .8-2L3.5 4.9 5.4 3l1.9 1.1a7.7 7.7 0 0 1 2-.8l.5-2.1h2.7l.5 2.1a7.7 7.7 0 0 1 2 .8L16.9 3l1.9 1.9-1.1 1.9a7.7 7.7 0 0 1 .8 2l2.1.5V12l-2.1.5a7.7 7.7 0 0 1-.8 2Z" />
    </IconBase>
  );
}

export function ShieldIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 3 5 6v5c0 4.2 2.7 8 7 10 4.3-2 7-5.8 7-10V6l-7-3Z" />
      <path d="m9.5 12 1.8 1.8L15 10" />
    </IconBase>
  );
}

export function TagIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M4 12V5.8C4 5 4.6 4.4 5.4 4.4h6.1l8.1 8.1a1.5 1.5 0 0 1 0 2.1l-5 5a1.5 1.5 0 0 1-2.1 0L4.4 13.4A2 2 0 0 1 4 12Z" />
      <circle cx="8.2" cy="8.2" r="1.1" />
    </IconBase>
  );
}

export function BuildingIcon(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M9 7h1" />
      <path d="M14 7h1" />
      <path d="M9 11h1" />
      <path d="M14 11h1" />
      <path d="M9 15h1" />
      <path d="M14 15h1" />
      <path d="M11 21v-3h2v3" />
    </IconBase>
  );
}
