import React, { useEffect, useState } from 'react';

type EvaluationCriterion = {
  name: string;
  coefficient: number;
};

type LiveEvaluation = {
  criterionScores: number[];
  previousCriterionScores: number[];
  criterionExplanations: string[];
  stageName?: string;
  starLevel?: number;
  evaluationTriggered?: boolean;
  stageScore20?: number;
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
        .filter(item => item.name.length > 0);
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

function readLiveEvaluation(): LiveEvaluation {
  if (typeof window === 'undefined') {
    return { criterionScores: [], previousCriterionScores: [], criterionExplanations: [] };
  }

  try {
    const raw = window.localStorage.getItem(LIVE_EVALUATION_KEY);
    if (!raw) {
      return { criterionScores: [], previousCriterionScores: [], criterionExplanations: [] };
    }

    const parsed = JSON.parse(raw) as {
      criterionScores?: unknown;
      previousCriterionScores?: unknown;
      criterionExplanations?: unknown;
      stageName?: unknown;
      starLevel?: unknown;
      evaluationTriggered?: unknown;
      stageScore20?: unknown;
    };

    const criterionScores = Array.isArray(parsed.criterionScores)
      ? parsed.criterionScores
          .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
          .map(value => Math.max(0, Math.min(100, Math.round(value))))
      : [];

    const previousCriterionScores = Array.isArray(parsed.previousCriterionScores)
      ? parsed.previousCriterionScores
          .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
          .map(value => Math.max(0, Math.min(100, Math.round(value))))
      : [];

    const criterionExplanations = Array.isArray(parsed.criterionExplanations)
      ? parsed.criterionExplanations
          .filter((value): value is string => typeof value === 'string')
      : [];

    return {
      criterionScores,
      previousCriterionScores,
      criterionExplanations,
      stageName: typeof parsed.stageName === 'string' ? parsed.stageName : undefined,
      starLevel: Number.isFinite(parsed.starLevel) ? Number(parsed.starLevel) : undefined,
      evaluationTriggered: parsed.evaluationTriggered === true,
      stageScore20: Number.isFinite(parsed.stageScore20) ? Number(parsed.stageScore20) : undefined
    };
  } catch {
    return { criterionScores: [], previousCriterionScores: [], criterionExplanations: [] };
  }
}

const EvaluationDashboard: React.FC = () => {
  const [criteria, setCriteria] = useState<EvaluationCriterion[]>([]);
  const [criterionScores, setCriterionScores] = useState<number[]>([]);
  const [previousCriterionScores, setPreviousCriterionScores] = useState<number[]>([]);
  const [criterionExplanations, setCriterionExplanations] = useState<string[]>([]);
  const [stageName, setStageName] = useState<string>('');
  const [starLevel, setStarLevel] = useState<number | null>(null);
  const [evaluationTriggered, setEvaluationTriggered] = useState<boolean>(false);
  const [stageScore20, setStageScore20] = useState<number>(7);
  const [expandedRows, setExpandedRows] = useState<Record<number, boolean>>({});

  useEffect(() => {
    const refresh = () => {
      setCriteria(readCriteria());
      const live = readLiveEvaluation();
      setCriterionScores(live.criterionScores);
      setPreviousCriterionScores(live.previousCriterionScores);
      setCriterionExplanations(live.criterionExplanations);
      setStageName(live.stageName ?? '');
      setStarLevel(Number.isFinite(live.starLevel) ? Number(live.starLevel) : null);
      setEvaluationTriggered(live.evaluationTriggered === true);
      setStageScore20(Number.isFinite(live.stageScore20) ? Number(live.stageScore20) : 7);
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
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-[#F3F4F6]">Evaluation Dashboard</h3>
      <div className="rounded-lg border border-slate-700 bg-[#0B1628] p-3">
        <p className="text-xs text-slate-300">
          Progression: <span className="text-cyan-300 font-medium">{stageName || 'N/A'}</span>
          {stageName && !stageName.toLowerCase().includes('introduction') && starLevel !== null ? (
            <span className="text-amber-300 font-medium"> {`- ${starLevel}★`}</span>
          ) : null}
        </p>
        <p className="text-xs text-slate-300 mt-1">
          Etat de correction: <span className={evaluationTriggered ? 'text-emerald-300 font-medium' : 'text-slate-400'}>
            {evaluationTriggered ? 'Evaluation appliquee (passage etoile/etape)' : 'Pas de correction sur ce tour'}
          </span>
        </p>
        <p className="text-xs text-slate-300 mt-1">
          Note etape (ponderee): <span className="text-fuchsia-300 font-semibold">{stageScore20.toFixed(1)}/20</span>
        </p>
      </div>

      <div className="space-y-2">
        {criteria.map((criterion, index) => {
          const score100 = criterionScores[index] ?? 0;
          const score20 = Math.round((score100 / 100) * 20);
          const previousScore100 = previousCriterionScores[index];
          const delta20 = Number.isFinite(previousScore100)
            ? ((score100 - previousScore100) / 100) * 20
            : null;
          const explanation = criterionExplanations[index]?.trim() || 'Pas d\'explication disponible pour cette variation.';
          const isExpanded = expandedRows[index] === true;

          return (
            <div key={`${criterion.name}-${index}`} className="rounded-lg border border-slate-700 bg-[#0B1628] p-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-200 truncate">{criterion.name}</p>
                <div className="flex items-center gap-2">
                  {delta20 !== null && (
                    <span className={`text-[11px] font-medium ${delta20 > 0 ? 'text-emerald-300' : delta20 < 0 ? 'text-rose-300' : 'text-slate-400'}`}>
                      {delta20 > 0 ? '+' : ''}{delta20.toFixed(1)}
                    </span>
                  )}
                  <p className="text-xs text-slate-300 font-semibold">{score20}/20</p>
                </div>
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-slate-700 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-400 to-rose-500 transition-all duration-500"
                  style={{ width: `${Math.max(0, Math.min(100, score100))}%` }}
                />
              </div>
              <button
                type="button"
                onClick={() => setExpandedRows(prev => ({ ...prev, [index]: !prev[index] }))}
                className="mt-2 text-[11px] text-sky-300 hover:text-sky-200 transition-colors"
              >
                {isExpanded ? 'Masquer explication' : 'Voir explication de variation'}
              </button>
              {isExpanded && (
                <p className="mt-1 text-[11px] text-slate-300 leading-relaxed">{explanation}</p>
              )}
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