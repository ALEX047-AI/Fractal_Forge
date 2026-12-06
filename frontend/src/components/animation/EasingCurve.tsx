import type { Easing } from '../../api/types';
import { easingPath } from './timelineMath';

/** Small preview of an easing curve (progress over time within a segment). */
export default function EasingCurve({
  easing,
  width = 34,
  height = 22,
  className = ''
}: {
  easing: Easing;
  width?: number;
  height?: number;
  className?: string;
}) {
  const pad = 2;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className} aria-hidden>
      <rect x="0.5" y="0.5" width={width - 1} height={height - 1} fill="none" stroke="rgb(var(--ff-line))" />
      <path
        d={`M${pad},${height - pad} L${width - pad},${pad}`}
        stroke="rgb(var(--ff-line))"
        strokeDasharray="2 2"
        fill="none"
      />
      <g transform={`translate(${pad} ${pad})`}>
        <path
          d={easingPath(easing, width - 2 * pad, height - 2 * pad)}
          fill="none"
          stroke="rgb(var(--ff-cyan))"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
