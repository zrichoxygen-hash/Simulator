import React, { useEffect, useState } from 'react';
import { Brain, Lightbulb, Layers, Settings, Megaphone, Check, Flag } from 'lucide-react';
import { motion } from 'framer-motion';

interface Phase {
  id: number;
  label: string;
  icon: React.ReactNode;
  status: 'complete' | 'active' | 'inactive';
}

type LiveEvaluation = {
  stageName?: string;
  stages?: Array<{ name?: string }>;
};

const VALIDATED_CONFIG_KEY = 'mentor-validated-config-v1';
const LIVE_EVALUATION_KEY = 'student-live-evaluation-v1';
const DEFAULT_STAGES = ['Introduction du projet', 'Exploration du besoin', 'Validation de la solution'];
const ICONS = [Brain, Lightbulb, Layers, Settings, Megaphone, Flag];

function readConfiguredStages(): string[] {
  if (typeof window === 'undefined') {
    return DEFAULT_STAGES;
  }

  try {
    const raw = window.localStorage.getItem(VALIDATED_CONFIG_KEY);
    if (!raw) {
      return DEFAULT_STAGES;
    }

    const parsed = JSON.parse(raw) as { stages?: Array<{ name?: unknown }> };
    const stages = Array.isArray(parsed.stages)
      ? parsed.stages
          .map(item => (typeof item?.name === 'string' ? item.name.trim() : ''))
          .filter(Boolean)
      : [];

    return stages.length > 0 ? stages : DEFAULT_STAGES;
  } catch {
    return DEFAULT_STAGES;
  }
}

function readCurrentStage(): string {
  if (typeof window === 'undefined') {
    return DEFAULT_STAGES[0];
  }

  try {
    const raw = window.localStorage.getItem(LIVE_EVALUATION_KEY);
    if (!raw) {
      return DEFAULT_STAGES[0];
    }

    const parsed = JSON.parse(raw) as LiveEvaluation;
    return typeof parsed.stageName === 'string' && parsed.stageName.trim() ? parsed.stageName : DEFAULT_STAGES[0];
  } catch {
    return DEFAULT_STAGES[0];
  }
}

const PhaseTracker: React.FC = () => {
  const [phases, setPhases] = useState<Phase[]>([]);

  useEffect(() => {
    const refresh = () => {
      const stageNames = readConfiguredStages();
      const currentStage = readCurrentStage();
      const activeIndex = Math.max(0, stageNames.findIndex(stage => stage === currentStage));

      setPhases(
        stageNames.map((label, index) => {
          const Icon = ICONS[index % ICONS.length];
          return {
            id: index + 1,
            label,
            icon: <Icon size={20} />,
            status: index < activeIndex ? 'complete' : index === activeIndex ? 'active' : 'inactive'
          };
        })
      );
    };

    refresh();
    window.addEventListener('mentor-config-updated', refresh as EventListener);
    const timer = window.setInterval(refresh, 1200);

    return () => {
      window.removeEventListener('mentor-config-updated', refresh as EventListener);
      window.clearInterval(timer);
    };
  }, []);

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