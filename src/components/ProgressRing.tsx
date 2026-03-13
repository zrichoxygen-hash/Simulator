import React from 'react';

interface ProgressRingProps {
  size: number;
  progress: number; // between 0 and 1
  label?: string;
}

const ProgressRing: React.FC<ProgressRingProps> = ({ size, progress, label }) => {
  const radius = size / 2 - 5;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - progress);

  return (
    <svg width={size} height={size} className="text-text">
      <circle
        stroke="#334155"
        fill="transparent"
        strokeWidth="10"
        r={radius}
        cx={size / 2}
        cy={size / 2}
      />
      <circle
        stroke="#38BDF8"
        fill="transparent"
        strokeWidth="10"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        r={radius}
        cx={size / 2}
        cy={size / 2}
      />
      {label && (
        <text x="50%" y="50%" textAnchor="middle" dy=".3em" className="fill-text">
          {label}
        </text>
      )}
    </svg>
  );
};

export default ProgressRing;