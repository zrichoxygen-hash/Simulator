import React from 'react';
import PhaseTracker from './PhaseTracker';
import EvaluationDashboard from './EvaluationDashboard';

const Sidebar: React.FC = () => {
  return (
    <aside className="w-full lg:w-[360px] lg:flex-shrink-0 p-4 lg:p-6 bg-[#1F2937] border border-[#374151] rounded-2xl lg:sticky lg:top-4 self-start lg:h-[calc(100vh-6rem)] lg:max-h-[calc(100vh-6rem)] overflow-y-auto flex flex-col gap-8">
      <PhaseTracker />
      <EvaluationDashboard />
    </aside>
  );
};

export default Sidebar;