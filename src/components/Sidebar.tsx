import React from 'react';
import PhaseTracker from './PhaseTracker';
import EvaluationDashboard from './EvaluationDashboard';

const Sidebar: React.FC = () => {
  return (
    <aside className="w-1/4 h-full p-6 bg-[#1F2937] border border-[#374151] flex flex-col gap-8">
      <PhaseTracker />
      <EvaluationDashboard />
    </aside>
  );
};

export default Sidebar;