import React from 'react';

interface ScoreCardProps {
  name: string;
  /** Raw score from API, 0–100 */
  score100: number;
}

function getRingColor(progress: number): string {
  if (progress >= 0.8) return '#EC4899'; // pink
  if (progress >= 0.6) return '#F97316'; // orange
  if (progress >= 0.4) return '#EAB308'; // yellow
  if (progress >= 0.2) return '#22C55E'; // green
  return '#3B82F6'; // blue
}

const BAR_SEGMENTS = [
  '#EC4899', // top – 80-100%
  '#F97316', // 60-80%
  '#EAB308', // 40-60%
  '#22C55E', // 20-40%
  '#3B82F6', // bottom – 0-20%
];

const ScoreCard: React.FC<ScoreCardProps> = ({ name, score100 }) => {
  const max = 20;
  const score = Math.round(score100 * max / 100);
  const progress = Math.max(0, Math.min(1, score / max));

  // ── Circular ring ──────────────────────────────────────────────
  const svgSize = 96;
  const strokeWidth = 6;
  const radius = svgSize / 2 - strokeWidth - 3;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  // Glowing dot position at the tip of the arc (starts at top = -90°)
  const angleRad = progress * 2 * Math.PI - Math.PI / 2;
  const dotX = svgSize / 2 + radius * Math.cos(angleRad);
  const dotY = svgSize / 2 + radius * Math.sin(angleRad);

  const ringColor = getRingColor(progress);

  // ── Vertical bar ───────────────────────────────────────────────
  const segH = 14;
  const barH = segH * BAR_SEGMENTS.length;
  // cursor Y from top: 0% → bottom of bar, 100% → top of bar
  const cursorY = (1 - progress) * barH;

  return (
    <div className="flex items-center gap-3 bg-[#0D1B2A] border border-slate-700/60 rounded-xl px-4 py-3 flex-shrink-0">
      {/* ── Left: name + score ── */}
      <div className="w-32">
        <p className="text-white font-bold text-sm leading-snug break-words">{name}</p>
        <p className="text-white font-bold text-sm mt-1">Score&nbsp;:&nbsp;{score}/{max}</p>
      </div>

      {/* ── Ring gauge ── */}
      <div style={{ filter: `drop-shadow(0 0 7px ${ringColor}aa)` }}>
        <svg width={svgSize} height={svgSize}>
          {/* track */}
          <circle
            cx={svgSize / 2} cy={svgSize / 2} r={radius}
            fill="none" stroke="#1E293B" strokeWidth={strokeWidth}
          />
          {/* progress arc */}
          <circle
            cx={svgSize / 2} cy={svgSize / 2} r={radius}
            fill="none"
            stroke={ringColor}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            style={{ transformOrigin: '50% 50%', transform: 'rotate(-90deg)' }}
          />
          {/* glowing dot at tip */}
          {progress > 0.03 && (
            <circle cx={dotX} cy={dotY} r={4.5} fill={ringColor} />
          )}
          {/* score number */}
          <text
            x={svgSize / 2} y={svgSize / 2 - 5}
            textAnchor="middle" fill="white"
            fontSize="22" fontWeight="700" fontFamily="system-ui,sans-serif"
          >
            {score}
          </text>
          {/* "sur 20" label */}
          <text
            x={svgSize / 2} y={svgSize / 2 + 13}
            textAnchor="middle" fill="#94A3B8"
            fontSize="9" fontFamily="system-ui,sans-serif"
          >
            sur 20
          </text>
        </svg>
      </div>

      {/* ── Vertical bar + cursor ── */}
      <div className="relative flex-shrink-0" style={{ width: 24, height: barH }}>
        {/* colored segments */}
        {BAR_SEGMENTS.map((color, i) => (
          <div
            key={i}
            className="absolute left-0"
            style={{
              width: 12,
              height: segH - 2,
              top: i * segH + 1,
              background: color,
              borderRadius: 2,
            }}
          />
        ))}
        {/* triangular cursor pointing left (◄) toward the bar */}
        <div
          className="absolute"
          style={{
            left: 14,
            top: cursorY - 5,
            width: 0,
            height: 0,
            borderTop: '5px solid transparent',
            borderBottom: '5px solid transparent',
            borderRight: `8px solid ${ringColor}`,
          }}
        />
      </div>
    </div>
  );
};

export default ScoreCard;
