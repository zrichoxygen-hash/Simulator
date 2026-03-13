import React from 'react';
import { Brain, Lightbulb, Layers, Settings, Megaphone, Check } from 'lucide-react';
import { motion } from 'framer-motion';

interface Phase {
  id: number;
  label: string;
  description: string;
  icon: React.ReactNode;
  status: 'complete' | 'active' | 'inactive';
}

const phases: Phase[] = [
  {
    id: 1,
    label: 'Understanding',
    description: 'Compréhension & Cadrage',
    icon: <Brain size={20} />, 
    status: 'complete'
  },
  {
    id: 2,
    label: 'Ideation',
    description: 'solutions',
    icon: <Lightbulb size={20} />, 
    status: 'active'
  },
  {
    id: 3,
    label: 'Development',
    description: 'Prototype',
    icon: <Layers size={20} />, 
    status: 'inactive'
  },
  {
    id: 4,
    label: 'Implementation',
    description: 'Execution',
    icon: <Settings size={20} />, 
    status: 'inactive'
  },
  {
    id: 5,
    label: 'Communication',
    description: 'Pitch',
    icon: <Megaphone size={20} />, 
    status: 'inactive'
  }
];

const PhaseTracker: React.FC = () => {
  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-[#F3F4F6]">Phase Tracker</h2>
      <div className="flex flex-col gap-4">
        {phases.map(p => {
          let bg = 'bg-[#4B5563]';
          let textColor = 'text-[#9CA3AF]';
          let additional: string = '';
          let glow: string = '';
          let content;
          if (p.status === 'complete') {
            bg = 'bg-[#10B981]';
            textColor = 'text-[#F3F4F6]';
            content = (
              <div className="flex items-center gap-2">
                {p.icon}
                <span>{p.id}. {p.label}</span>
                <Check size={16} className="text-[#F3F4F6] ml-auto" />
              </div>
            );
          } else if (p.status === 'active') {
            bg = 'bg-[#164E63]';
            textColor = 'text-[#F3F4F6]';
            glow = 'drop-shadow-[0_0_15px_rgba(34,211,238,0.5)]';
            content = (
              <div className="flex items-center gap-2">
                {p.icon}
                <span>{p.id}. {p.label}</span>
                <span className="ml-auto text-sm text-[#22D3EE] uppercase">active</span>
              </div>
            );
          } else {
            // inactive
            content = (
              <div className="flex items-center gap-2">
                {p.icon}
                <span>{p.id}. {p.label}</span>
              </div>
            );
          }

          if (p.status === 'active') {
            return (
              <motion.div
                key={p.id}
                className={`${bg} ${textColor} px-4 py-2 rounded-lg ${glow}`}
                animate={{ scale: [1, 1.02, 1] }}
                transition={{ duration: 1.5, repeat: Infinity }}
              >
                {content}
              </motion.div>
            );
          }

          return (
            <div key={p.id} className={`${bg} ${textColor} px-4 py-2 rounded-lg`}> 
              {content}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default PhaseTracker;