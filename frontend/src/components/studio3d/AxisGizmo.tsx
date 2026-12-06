/** Orientation gizmo: world axes projected with the current camera basis. */
import { cameraBasis, projectAxis, type CameraState, type Vec3 } from './camera';

const AXES: { v: Vec3; label: string; color: string }[] = [
  { v: [1, 0, 0], label: 'X', color: 'rgb(var(--ff-err))' },
  { v: [0, 1, 0], label: 'Y', color: 'rgb(var(--ff-ok))' },
  { v: [0, 0, 1], label: 'Z', color: 'rgb(var(--ff-cyan))' }
];

export default function AxisGizmo({ camera }: { camera: CameraState }) {
  const b = cameraBasis(camera);
  const items = AXES.map((a) => ({ ...a, p: projectAxis(b, a.v) })).sort((x, y) => y.p.depth - x.p.depth);
  return (
    <svg width="64" height="64" viewBox="-32 -32 64 64" aria-hidden className="opacity-90">
      <circle r="1.6" fill="rgb(var(--ff-mute))" />
      {items.map((a) => {
        const x = a.p.x * 22;
        const y = a.p.y * 22;
        const behind = a.p.depth > 0;
        return (
          <g key={a.label} opacity={behind ? 0.45 : 1}>
            <line x1="0" y1="0" x2={x} y2={y} stroke={a.color} strokeWidth="1.3" />
            <text
              x={x * 1.18}
              y={y * 1.18 + 3}
              textAnchor="middle"
              fill={a.color}
              fontSize="8"
              fontFamily="JetBrains Mono, monospace"
            >
              {a.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
