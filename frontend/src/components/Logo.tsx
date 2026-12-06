/** Recursive geometric mark: nested rotated squares around a fractal node. */
export default function FFLogo({ size = 22, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} role="img" aria-label="FractalForge">
      <defs>
        <linearGradient id="ff-logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="rgb(var(--ff-accent))" />
          <stop offset="100%" stopColor="rgb(var(--ff-cyan))" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="6" fill="none" stroke="rgb(var(--ff-line))" />
      <rect
        x="7"
        y="7"
        width="18"
        height="18"
        fill="none"
        stroke="url(#ff-logo-g)"
        strokeWidth="1.6"
        transform="rotate(45 16 16)"
      />
      <rect
        x="11.5"
        y="11.5"
        width="9"
        height="9"
        fill="none"
        stroke="rgb(var(--ff-cyan))"
        strokeWidth="1.4"
        transform="rotate(22.5 16 16)"
      />
      <rect x="14.4" y="14.4" width="3.2" height="3.2" fill="rgb(var(--ff-accent))" transform="rotate(45 16 16)" />
      <circle cx="16" cy="4.6" r="1.1" fill="rgb(var(--ff-cyan))" />
      <circle cx="16" cy="27.4" r="1.1" fill="rgb(var(--ff-accent))" />
    </svg>
  );
}
