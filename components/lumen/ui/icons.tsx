// Small stroke icons that inherit size from className and color from currentColor.
type IconProps = { className?: string };

function IconFrame({ className, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

export function SettingsIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </IconFrame>
  );
}

export function PresentIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <path d="M7 4.5v15l12-7.5z" fill="currentColor" />
    </IconFrame>
  );
}

export function StopIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" />
    </IconFrame>
  );
}

export function BellIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </IconFrame>
  );
}

export function ScreenBlankIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <rect x="2.5" y="4" width="19" height="13" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </IconFrame>
  );
}

export function ScreenBlackIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <rect x="2.5" y="4" width="19" height="13" rx="2" fill="currentColor" />
      <path d="M8 21h8M12 17v4" />
    </IconFrame>
  );
}

export function NewLineupIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <path d="M3 6h12M3 12h12M3 18h8M18 15v6M15 18h6" />
    </IconFrame>
  );
}

export function UploadIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="M17 8l-5-5-5 5M12 3v12" />
    </IconFrame>
  );
}

export function DuplicateSongIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <path d="M9 18V5l10-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="16" cy="16" r="3" />
      <path d="M20 21v-4M18 19h4" />
    </IconFrame>
  );
}

export function SectionsIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <rect x="3" y="3" width="18" height="7" rx="1.5" />
      <rect x="3" y="14" width="18" height="7" rx="1.5" />
      <path d="M6.5 6.5h5M6.5 17.5h5" />
    </IconFrame>
  );
}

export function LineupInactiveIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <circle cx="12" cy="12" r="9" />
    </IconFrame>
  );
}

export function LineupActiveIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <circle cx="12" cy="12" r="10" fill="currentColor" stroke="none" />
      <path d="M8 12.5l2.5 2.5L16 9.5" stroke="white" />
    </IconFrame>
  );
}

export function TrashIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
    </IconFrame>
  );
}

export function SongsTabIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </IconFrame>
  );
}

export function BibleTabIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z" />
      <path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5M12 7v6M9.5 9.5h5" />
    </IconFrame>
  );
}

export function LineupsTabIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
    </IconFrame>
  );
}

export function MediaTabIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path d="M21 15l-5-5L5 21" />
    </IconFrame>
  );
}

export function ApplyToAllIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <path d="M12 2 2 7l10 5 10-5-10-5z" />
      <path d="M2 17l10 5 10-5M2 12l10 5 10-5" />
    </IconFrame>
  );
}

export function ApplyToRemainingIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <path d="M4 12h12M11 6l6 6-6 6M20 5v14" />
    </IconFrame>
  );
}

export function EditIcon({ className }: IconProps) {
  return (
    <IconFrame className={className}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" />
    </IconFrame>
  );
}
