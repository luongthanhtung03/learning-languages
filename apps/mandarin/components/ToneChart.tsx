"use client";

export type Line = { shape: number[]; kind: "native" | "you" | "previous" };

const TOP = 10; // semitones above normal voice shown at the top edge
const BOTTOM = -12;
const W = 600;
const H = 240;
const PAD = { l: 64, r: 12, t: 12, b: 12 };

const x = (i: number, n: number) => PAD.l + (i / Math.max(1, n - 1)) * (W - PAD.l - PAD.r);
const y = (st: number) => PAD.t + ((TOP - Math.max(BOTTOM, Math.min(TOP, st))) / (TOP - BOTTOM)) * (H - PAD.t - PAD.b);

const STYLE: Record<Line["kind"], { stroke: string; width: number; dash?: string; opacity: number }> = {
  native: { stroke: "var(--listen)", width: 4, opacity: 1 },
  you: { stroke: "var(--accent)", width: 4, opacity: 1 },
  previous: { stroke: "var(--accent)", width: 2, dash: "4 6", opacity: 0.45 },
};

/**
 * Tone lines on one chart. y = semitones around each speaker's normal voice (0 = normal),
 * x = time stretched to the same length, so the native line and yours can be compared by shape.
 */
export function ToneChart({ lines, small = false }: { lines: Line[]; small?: boolean }) {
  const guides = [
    { st: 6, label: "high" },
    { st: 0, label: "normal" },
    { st: -6, label: "low" },
  ];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={small ? "h-16 w-40" : "w-full"} role="img" aria-label="Tone lines">
      {!small &&
        guides.map((g) => (
          <g key={g.st}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(g.st)} y2={y(g.st)} stroke="var(--border)" strokeDasharray={g.st ? "3 5" : undefined} />
            <text x={PAD.l - 10} y={y(g.st) + 5} textAnchor="end" fontSize="15" fill="var(--muted)">
              {g.label}
            </text>
          </g>
        ))}
      {small && <line x1={PAD.l} x2={W - PAD.r} y1={y(0)} y2={y(0)} stroke="var(--border)" strokeWidth={4} />}
      {lines.map((l, i) => {
        const s = STYLE[l.kind];
        return (
          <polyline
            key={`${l.kind}-${i}`}
            points={l.shape.map((v, k) => `${x(k, l.shape.length).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}
            fill="none"
            stroke={s.stroke}
            strokeWidth={small ? s.width * 2.5 : s.width}
            strokeDasharray={s.dash}
            strokeOpacity={s.opacity}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      })}
    </svg>
  );
}

export function Legend() {
  return (
    <div className="flex gap-4 text-xs text-muted">
      <span className="flex items-center gap-1.5">
        <span className="h-1 w-5 rounded-full bg-listen" /> native
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-1 w-5 rounded-full bg-accent" /> you
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-0.5 w-5 rounded-full bg-accent opacity-50" /> your last try
      </span>
    </div>
  );
}
