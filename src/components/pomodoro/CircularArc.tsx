import { useId } from "react";

type CircularArcProps = {
  progress: number;
  size: number;
  stroke: number;
  className?: string;
  trackClassName?: string;
  gradient?: readonly [string, string];
};

export function CircularArc({ progress, size, stroke, className = "stroke-current", trackClassName = "stroke-white/10", gradient }: CircularArcProps) {
  const gradientId = useId();
  const r = (size - stroke) / 2;
  const cx = size / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - Math.max(0, Math.min(1, progress)));

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="-rotate-90"
      aria-hidden
    >
      {gradient && <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={gradient[0]} />
          <stop offset="100%" stopColor={gradient[1]} />
        </linearGradient>
      </defs>}
      <circle
        cx={cx}
        cy={cx}
        r={r}
        fill="none"
        className={trackClassName}
        strokeWidth={stroke}
      />
      <circle
        cx={cx}
        cy={cx}
        r={r}
        fill="none"
        className={`${className} motion-safe:transition-[stroke-dashoffset] duration-300 ease-out`}
        stroke={gradient ? `url(#${gradientId})` : undefined}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={offset}
      />
    </svg>
  );
}
