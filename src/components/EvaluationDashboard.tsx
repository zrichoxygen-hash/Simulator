import React, { useEffect, useState } from 'react';

type EvaluationCriterion = {
  name: string;
  coefficient: number;
};

const CRITERIA_STORAGE_KEY = 'mentor-evaluation-criteria-v1';
const VALIDATED_CONFIG_KEY = 'mentor-validated-config-v1';
const LIVE_EVALUATION_KEY = 'student-live-evaluation-v1';

function readCriteria(): EvaluationCriterion[] {
  if (typeof window === 'undefined') {
    return [];
  }

  const fromRaw = (raw: string | null): EvaluationCriterion[] => {
    if (!raw) {
      return [];
    }

    try {
      const parsed = JSON.parse(raw) as Array<{ name?: unknown; coefficient?: unknown; score?: unknown }>;
      return parsed
        .map(item => ({
          name: typeof item?.name === 'string' ? item.name.trim() : '',
          coefficient: Number.isFinite(item?.coefficient)
            ? Number(item.coefficient)
            : Number.isFinite(item?.score)
              ? Number(item.score)
              : 100
        }))
        .filter(item => item.name.length > 0)
        .slice(0, 5);
    } catch {
      return [];
    }
  };

  try {
    const validatedRaw = window.localStorage.getItem(VALIDATED_CONFIG_KEY);
    if (validatedRaw) {
      const validated = JSON.parse(validatedRaw) as { criteria?: unknown };
      if (Array.isArray(validated.criteria)) {
        const fromValidated = fromRaw(JSON.stringify(validated.criteria));
        if (fromValidated.length > 0) {
          return fromValidated;
        }
      }
    }
  } catch {
    // Fallback handled below.
  }

  return fromRaw(window.localStorage.getItem(CRITERIA_STORAGE_KEY));
}

function readLiveScores(): number[] {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(LIVE_EVALUATION_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw) as { criterionScores?: unknown };
    if (!Array.isArray(parsed.criterionScores)) {
      return [];
    }

    return parsed.criterionScores
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
      .slice(0, 5)
      .map(value => Math.max(0, Math.min(100, Math.round(value))));
  } catch {
    return [];
  }
}

const EvaluationDashboard: React.FC = () => {
  const [criteria, setCriteria] = useState<EvaluationCriterion[]>([]);
  const [criterionScores, setCriterionScores] = useState<number[]>([]);

  useEffect(() => {
    const refresh = () => {
      setCriteria(readCriteria());
      setCriterionScores(readLiveScores());
    };

    refresh();
    const timer = window.setInterval(refresh, 1200);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-[#F3F4F6]">Evaluation Dashboard</h3>

      <div className="space-y-2">
        {criteria.slice(0, 5).map((criterion, index) => {
          const score100 = criterionScores[index] ?? 0;
          const score20 = Math.round((score100 / 100) * 20);

          return (
            <div key={`${criterion.name}-${index}`} className="rounded-lg border border-slate-700 bg-[#0B1628] p-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-200 truncate">{criterion.name}</p>
                <p className="text-xs text-slate-300 font-semibold">{score20}/20</p>
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-slate-700 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-400 to-rose-500 transition-all duration-500"
                  style={{ width: `${Math.max(0, Math.min(100, score100))}%` }}
                />
              </div>
            </div>
          );
        })}
        {criteria.length === 0 && (
          <p className="text-xs text-slate-400">Aucun critere charge. Valide la configuration admin pour activer l'evaluation live.</p>
        )}
      </div>
    </div>
  );
};

export default EvaluationDashboard;