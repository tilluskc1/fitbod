interface IconProps {
  size?: number;
  className?: string;
}

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
});

export function ChevronIcon({ size = 20 }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={1.6}>
      <path d="m9.5 5.5 7 6.5-7 6.5" />
    </svg>
  );
}

export function ArrowIcon({ size = 19 }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={1.8}>
      <path d="M4 12h15M13.5 6.5 20 12l-6.5 5.5" />
    </svg>
  );
}

export function ClockIcon({ size = 18 }: IconProps) {
  return (
    <svg {...base(size)}>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 7.4V12l3.2 2" />
    </svg>
  );
}

export function CheckIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={2}>
      <path d="m5 12.6 4.4 4.4L19 6.6" />
    </svg>
  );
}

export function DownloadIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 3.8v10.4M7.8 10.4 12 14.6l4.2-4.2" />
      <path d="M4.4 16.6v2.2a1.6 1.6 0 0 0 1.6 1.6h12a1.6 1.6 0 0 0 1.6-1.6v-2.2" />
    </svg>
  );
}

export function EditIcon({ size = 18 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M4 20h4.2L19.3 8.9a2.2 2.2 0 0 0 0-3.1l-1.1-1.1a2.2 2.2 0 0 0-3.1 0L4 15.8z" />
      <path d="m13.8 5.9 4.3 4.3" />
    </svg>
  );
}

/** (#307) The iOS Share glyph, inline in the install steps. */
export function ShareIcon({ size = 16 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 3v12M8 7l4-4 4 4" />
      <path d="M8 10H6.5A1.5 1.5 0 0 0 5 11.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 17.5 10H16" />
    </svg>
  );
}

export function PhoneIcon({ size = 20 }: IconProps) {
  return (
    <svg {...base(size)}>
      <rect x="6.5" y="2.8" width="11" height="18.4" rx="2.4" />
      <path d="M12 7.6v6.2M9.4 11.4 12 14l2.6-2.6" />
    </svg>
  );
}

export function LockIcon({ size = 20 }: IconProps) {
  return (
    <svg {...base(size)}>
      <rect x="4.6" y="10.4" width="14.8" height="9.8" rx="2.2" />
      <path d="M8.4 10.4V8.2a3.6 3.6 0 0 1 7.2 0v2.2" />
    </svg>
  );
}

export function MoreIcon({ size = 20 }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={2.6}>
      <path d="M12 5.5h.01M12 12h.01M12 18.5h.01" />
    </svg>
  );
}

export function BackIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={1.9}>
      <path d="m14 5.5-6.5 6.5 6.5 6.5" />
    </svg>
  );
}

export function CloseIcon({ size = 20 }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={1.9}>
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  );
}

export function GoalIcon({ size = 20 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M12 21a9 9 0 1 0-9-9" />
      <path d="M12 16.4A4.4 4.4 0 1 0 7.6 12" />
      <path d="M3 12h3.2M12 3v3.2M20.4 4 12 12.4" />
    </svg>
  );
}

export function DumbbellIcon({ size = 20 }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={1.6}>
      <path d="M3.4 9.6v4.8M6.6 7.6v8.8M17.4 7.6v8.8M20.6 9.6v4.8M6.6 12h10.8" />
    </svg>
  );
}

export function SettingsIcon({ size = 21 }: IconProps) {
  return (
    <svg {...base(size)}>
      <path d="M4 7h8M16 7h4M4 17h4M12 17h8" />
      <circle cx="14" cy="7" r="2.2" />
      <circle cx="10" cy="17" r="2.2" />
    </svg>
  );
}

export function BarIcon({ size = 40 }: IconProps) {
  return (
    <svg {...base(size)} strokeWidth={2.4} aria-hidden>
      <path d="M7 20v-6M12 20V8M17 20v-9" />
    </svg>
  );
}

/* (#430) Glyphs the self-hosted Material subset lacks, drawn at the same optical size (stroke 2, round). */
const strong = (size: number) => ({ ...base(size), strokeWidth: 2, style: { flex: 'none' as const } });

export function MoreHorizIcon({ size = 22 }: IconProps) {
  return (
    <svg {...strong(size)}>
      <circle cx="5" cy="12" r="1.6" fill="currentColor" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" />
      <circle cx="19" cy="12" r="1.6" fill="currentColor" />
    </svg>
  );
}

export function HideIcon({ size = 18 }: IconProps) {
  return (
    <svg {...strong(size)}>
      <path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M4 4l16 16" />
    </svg>
  );
}

export function CheckCircleIcon({ size = 20 }: IconProps) {
  return (
    <svg {...strong(size)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.5l2.7 2.7L16 9.5" />
    </svg>
  );
}

export function LogSetIcon({ size = 20 }: IconProps) {
  return (
    <svg {...strong(size)}>
      <path d="M4 20l1-4L16.5 4.5a2 2 0 012.8 0l.2.2a2 2 0 010 2.8L8 19z" />
      <path d="M14.5 6.5l3 3" />
    </svg>
  );
}

export function SwapIcon({ size = 20 }: IconProps) {
  return (
    <svg {...strong(size)}>
      <path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" />
    </svg>
  );
}

export function FlagIcon({ size = 20 }: IconProps) {
  return (
    <svg {...strong(size)}>
      <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
    </svg>
  );
}

export function SendIcon({ size = 20 }: IconProps) {
  return (
    <svg {...strong(size)}>
      <path d="M12 19V5M6 11l6-6 6 6" />
    </svg>
  );
}

/** The centre Ask when voice is blocked: a question mark in the mic's place. */
export function HelpIcon({ size = 28 }: IconProps) {
  return (
    <svg {...strong(size)}>
      <path d="M9.2 9.2a2.9 2.9 0 015.6 1c0 2-2.8 2.6-2.8 4.3" />
      <circle cx="12" cy="18.2" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** (#430) The pencil in the typed Ask field when voice is blocked (the mock's edit_note; not in the icon font subset). */
export function PencilIcon({ size = 22 }: IconProps) {
  return (
    <svg {...base(size)} className="ask-pencil">
      <path d="M4 20l1-4L16.5 4.5a2 2 0 012.8 0l.2.2a2 2 0 010 2.8L8 19z" />
      <path d="M14.5 6.5l3 3" />
    </svg>
  );
}

/** (S10) Filled glyphs for the reminders card, from the approved mockup. */
const filled = (size: number) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true });

export function BellIcon({ size = 20 }: IconProps) {
  return (
    <svg {...filled(size)}>
      <path d="M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6v-5c0-3.1-1.6-5.6-4.5-6.3V4a1.5 1.5 0 0 0-3 0v.7C7.6 5.4 6 7.9 6 11v5l-2 2v1h16v-1l-2-2z" />
    </svg>
  );
}

export function CalendarIcon({ size = 16 }: IconProps) {
  return (
    <svg {...filled(size)}>
      <path d="M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V10h14v10z" />
    </svg>
  );
}

export function FlameIcon({ size = 22 }: IconProps) {
  return (
    <svg {...filled(size)}>
      <path d="M13.5.7s.7 2.7.7 4.9c0 2.1-1.4 3.8-3.5 3.8S7.4 7.9 7.4 6l.1-.4C5.5 7.8 4.4 10.7 4.4 13.4 4.4 18.1 8.2 22 13 22s8.6-3.9 8.6-8.6C21.6 8.1 18.4 3.7 13.5.7z" />
    </svg>
  );
}
