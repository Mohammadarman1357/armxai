export function ArmxLogo({ className = 'h-6 w-6' }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="armx-mark-bg" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill="url(#armx-mark-bg)" />
      <rect
        x="0.5"
        y="0.5"
        width="31"
        height="31"
        rx="7.5"
        stroke="white"
        strokeOpacity="0.18"
      />
      <path
        d="M9.2 23.2L16 8.2L22.8 23.2"
        stroke="white"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12.2 17.8H19.8"
        stroke="white"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <circle cx="16" cy="8.2" r="1.4" fill="#93C5FD" />
    </svg>
  );
}

export const NexusLogo = ArmxLogo;
