import React from 'react';
import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';

const radarData = [
  { subject: 'Ideation', A: 120, fullMark: 150 },
  { subject: 'Methodology', A: 98, fullMark: 150 },
  { subject: 'Iteration', A: 86, fullMark: 150 },
  { subject: 'Completion', A: 99, fullMark: 150 },
  { subject: 'Effort', A: 85, fullMark: 150 }
];

const barData = [
  { name: 'Phase 1', score: 100 },
  { name: 'Phase 2', score: 95 },
  { name: 'Phase 3', score: 60 },
  { name: 'Phase 4', score: 80 },
  { name: 'Phase 5', score: 75 }
];

const PerformanceAnalytics: React.FC = () => {
  return (
    <div className="bg-[#334155] border border-slate-700 rounded-2xl shadow-2xl backdrop-blur p-6">
      <h2 className="text-xl font-semibold mb-4">Performance Analytics</h2>
      <div className="flex justify-around mb-6">
        <div className="bg-[#1E293B] rounded-lg p-4 w-32 text-center">
          <div className="text-sm text-gray-400 mb-1">Global Average</div>
          <div className="text-2xl font-bold">49.50</div>
        </div>
        <div className="bg-[#1E293B] rounded-lg p-4 w-32 text-center">
          <div className="text-sm text-gray-400 mb-1">Completion Rate</div>
          <div className="text-2xl font-bold">80.0%</div>
        </div>
        <div className="bg-[#1E293B] rounded-lg p-4 w-32 text-center">
          <div className="text-sm text-gray-400 mb-1">Effort Score</div>
          <div className="text-2xl font-bold">40</div>
        </div>
      </div>
      <div className="flex gap-6">
        <div className="flex-1">
          <h4 className="text-sm font-semibold mb-2">Methodology Balance</h4>
          <ResponsiveContainer width="100%" height={200}>
            <RadarChart data={radarData}>
              <PolarGrid stroke="#475569" />
              <PolarAngleAxis dataKey="subject" stroke="#E2E8F0" style={{ fontSize: 12 }} />
              <PolarRadiusAxis stroke="#475569" />
              <Radar
                name="Score"
                dataKey="A"
                stroke="#38BDF8"
                fill="#38BDF8"
                fillOpacity={0.3}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
        <div className="flex-1">
          <h4 className="text-sm font-semibold mb-2">Performance by Phase</h4>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={barData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#475569" />
              <XAxis dataKey="name" stroke="#E2E8F0" style={{ fontSize: 12 }} />
              <YAxis stroke="#E2E8F0" style={{ fontSize: 12 }} />
              <Tooltip
                contentStyle={{ background: '#1E293B', border: '1px solid #475569', borderRadius: '8px' }}
                labelStyle={{ color: '#E2E8F0' }}
              />
              <Bar dataKey="score" fill="#38BDF8" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

export default PerformanceAnalytics;