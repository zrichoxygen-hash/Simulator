import React, { useEffect, useState } from 'react';

type Criterion = { name: string; coefficient: number };
type InterviewStage = { name: string };

const CRITERIA_STORAGE_KEY = 'mentor-evaluation-criteria-v1';
const SCRIPT_STORAGE_KEY = 'mentor-script-reference-v1';
const STAGES_STORAGE_KEY = 'mentor-interview-stages-v1';
const VALIDATED_CONFIG_KEY = 'mentor-validated-config-v1';

const DEFAULT_CRITERIA: Criterion[] = [
  { name: 'Methodology Application (SCAMPER)', coefficient: 100 },
  { name: 'Method Application, (Prototype)', coefficient: 100 },
  { name: 'Structural Application (Pitch)', coefficient: 100 }
];

const DEFAULT_STAGES: InterviewStage[] = [
  { name: 'Introduction du projet' },
  { name: 'Exploration du besoin' },
  { name: 'Validation de la solution' }
];

function loadCriteria(): Criterion[] {
  if (typeof window === 'undefined') {
    return DEFAULT_CRITERIA;
  }

  try {
    const raw = window.localStorage.getItem(CRITERIA_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_CRITERIA;
    }

    const parsed = JSON.parse(raw) as Array<{ name?: unknown; score?: unknown; coefficient?: unknown }>;
    const normalized = parsed
      .filter(item => typeof item?.name === 'string' && item.name.trim().length > 0)
      .map(item => ({
        name: String(item.name).trim(),
        coefficient: Number.isFinite(item.score)
          ? Number(item.score)
          : Number.isFinite(item.coefficient)
            ? Number(item.coefficient)
            : 100
      }));

    return normalized.length > 0 ? normalized : DEFAULT_CRITERIA;
  } catch {
    return DEFAULT_CRITERIA;
  }
}

function loadScriptReference(defaultValue: string): string {
  if (typeof window === 'undefined') {
    return defaultValue;
  }

  const stored = window.localStorage.getItem(SCRIPT_STORAGE_KEY);
  if (!stored || !stored.trim()) {
    return defaultValue;
  }

  return stored;
}

function loadStages(): InterviewStage[] {
  if (typeof window === 'undefined') {
    return DEFAULT_STAGES;
  }

  try {
    const raw = window.localStorage.getItem(STAGES_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_STAGES;
    }

    const parsed = JSON.parse(raw) as Array<{ name?: unknown }>;
    const normalized = parsed
      .filter(item => typeof item?.name === 'string' && item.name.trim().length > 0)
      .map(item => ({ name: String(item.name).trim() }));

    return normalized.length > 0 ? normalized : DEFAULT_STAGES;
  } catch {
    return DEFAULT_STAGES;
  }
}

function loadValidatedConfiguration(): { scriptReference: string; criteria: Criterion[]; stages: InterviewStage[]; validatedAt: string } | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(VALIDATED_CONFIG_KEY);
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as {
      scriptReference?: unknown;
      criteria?: Array<{ name?: unknown; score?: unknown; coefficient?: unknown }>;
      stages?: Array<{ name?: unknown }>;
      validatedAt?: unknown;
    };

    const criteria = Array.isArray(parsed.criteria)
      ? parsed.criteria
          .filter(item => typeof item?.name === 'string' && item.name.trim().length > 0)
          .map(item => ({
            name: String(item.name).trim(),
            coefficient: Number.isFinite(item.coefficient)
              ? Number(item.coefficient)
              : Number.isFinite(item.score)
                ? Number(item.score)
                : 100
          }))
      : [];

    const stages = Array.isArray(parsed.stages)
      ? parsed.stages
          .filter(item => typeof item?.name === 'string' && item.name.trim().length > 0)
          .map(item => ({ name: String(item.name).trim() }))
      : [];

    return {
      scriptReference: typeof parsed.scriptReference === 'string' && parsed.scriptReference.trim()
        ? parsed.scriptReference
        : '',
      criteria,
      stages,
      validatedAt: typeof parsed.validatedAt === 'string' ? parsed.validatedAt : ''
    };
  } catch {
    return null;
  }
}

const MentorConfig: React.FC = () => {
  const defaultPrompt = `Modular solar charger concept. We are monetizing this modular solar
charger.
Validate this phase I need to apply the SCAMPER method. Start by
describing how you could 'Substitute' a key component. I am evaluating
your structural thinking now.
We'll focus on compatibility and sustainable materials, offering a longer
lifecycle.`;
  const [prompt, setPrompt] = useState(defaultPrompt);
  const [criteria, setCriteria] = useState<Criterion[]>(DEFAULT_CRITERIA);
  const [stages, setStages] = useState<InterviewStage[]>(DEFAULT_STAGES);
  const [newCriterion, setNewCriterion] = useState('');
  const [newStage, setNewStage] = useState('');
  const [validatedAt, setValidatedAt] = useState<string>('');
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const validated = loadValidatedConfiguration();
    if (validated) {
      setPrompt(validated.scriptReference || loadScriptReference(defaultPrompt));
      setCriteria(validated.criteria.length > 0 ? validated.criteria : loadCriteria());
      setStages(validated.stages.length > 0 ? validated.stages : loadStages());
      setValidatedAt(validated.validatedAt);
      setIsHydrated(true);
      return;
    }

    setPrompt(loadScriptReference(defaultPrompt));
    setCriteria(loadCriteria());
    setStages(loadStages());
    setIsHydrated(true);

    try {
      const raw = window.localStorage.getItem(VALIDATED_CONFIG_KEY);
      if (!raw) {
        return;
      }

      const parsed = JSON.parse(raw) as { validatedAt?: unknown };
      if (typeof parsed.validatedAt === 'string') {
        setValidatedAt(parsed.validatedAt);
      }
    } catch {
      // ignore malformed local config
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && isHydrated) {
      window.localStorage.setItem(CRITERIA_STORAGE_KEY, JSON.stringify(criteria));
    }
  }, [criteria, isHydrated]);

  useEffect(() => {
    if (typeof window !== 'undefined' && isHydrated) {
      window.localStorage.setItem(STAGES_STORAGE_KEY, JSON.stringify(stages));
    }
  }, [stages, isHydrated]);

  useEffect(() => {
    if (typeof window !== 'undefined' && isHydrated) {
      window.localStorage.setItem(SCRIPT_STORAGE_KEY, prompt);
    }
  }, [prompt, isHydrated]);

  const addCriterion = () => {
    if (newCriterion.trim()) {
      setCriteria(prev => [...prev, { name: newCriterion.trim(), coefficient: 100 }]);
      setNewCriterion('');
    }
  };

  const addStage = () => {
    if (newStage.trim()) {
      setStages(prev => [...prev, { name: newStage.trim() }]);
      setNewStage('');
    }
  };

  const updateStage = (index: number, name: string) => {
    setStages(prev => prev.map((stage, stageIndex) => (stageIndex === index ? { name } : stage)));
  };

  const removeStage = (index: number) => {
    setStages(prev => prev.filter((_, stageIndex) => stageIndex !== index));
  };

  const updateCoefficient = (index: number, coefficient: number) => {
    setCriteria(prev => {
      const updated = [...prev];
      updated[index].coefficient = coefficient;
      return updated;
    });
  };

  const removeCriterion = (index: number) => {
    setCriteria(prev => prev.filter((_, i) => i !== index));
  };

  const validateConfiguration = () => {
    if (typeof window === 'undefined') {
      return;
    }

    const now = new Date().toISOString();
    const payload = {
      scriptReference: prompt,
      criteria,
      stages,
      validatedAt: now
    };

    window.localStorage.setItem(CRITERIA_STORAGE_KEY, JSON.stringify(criteria));
    window.localStorage.setItem(SCRIPT_STORAGE_KEY, prompt);
    window.localStorage.setItem(STAGES_STORAGE_KEY, JSON.stringify(stages));
    window.localStorage.setItem(VALIDATED_CONFIG_KEY, JSON.stringify(payload));
    window.dispatchEvent(new CustomEvent('mentor-config-updated', { detail: payload }));
    setValidatedAt(now);
  };

  return (
    <div className="bg-[#334155] border border-slate-700 rounded-2xl shadow-2xl backdrop-blur p-6">
      <h2 className="text-xl font-semibold mb-4">Mentor Configuration</h2>
      <div className="mb-6">
        <label className="block text-sm mb-2">Master System Prompt</label>
        <textarea
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          className="w-full h-32 bg-[#1E293B] border border-slate-600 rounded-xl p-3 text-[#E2E8F0] font-mono text-sm resize-none focus:outline-none"
        />
      </div>
      <div>
        <h3 className="text-lg font-semibold mb-3">Dynamic Evaluation Criteria</h3>
        <p className="text-xs text-slate-300 mb-3">Coefficient shown as value / 100 for each criterion.</p>
        <div className="space-y-2 mb-4">
          {criteria.map((c, i) => (
            <div key={i} className="flex items-center gap-3">
              <input
                type="text"
                value={c.name}
                readOnly
                className="flex-1 bg-[#1E293B] border border-slate-600 rounded-lg px-3 py-2 text-[#E2E8F0] text-sm"
              />
              <div className="flex items-center gap-2 w-32">
                <span className="text-xs">{c.coefficient}</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={c.coefficient}
                  onChange={e => updateCoefficient(i, parseInt(e.target.value, 10))}
                  className="h-1 flex-1 bg-slate-700 rounded-lg accent-[#38BDF8]"
                />
                <span className="text-xs">/100</span>
              </div>
              <button onClick={() => removeCriterion(i)} className="text-red-400 hover:text-red-600">
                X
              </button>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={newCriterion}
            onChange={e => setNewCriterion(e.target.value)}
            placeholder="New criterion name"
            className="flex-1 bg-[#1E293B] border border-slate-600 rounded-lg px-3 py-2 text-[#E2E8F0] text-sm focus:outline-none"
          />
          <button
            onClick={addCriterion}
            className="px-4 py-2 bg-transparent border border-slate-600 rounded-lg hover:bg-slate-700 text-[#E2E8F0] text-sm"
          >
            Add Criterion
          </button>
          <button
            onClick={validateConfiguration}
            className="px-4 py-2 bg-[#38BDF8]/20 border border-[#38BDF8] rounded-lg hover:bg-[#38BDF8]/30 text-[#E2E8F0] text-sm"
          >
            Validate Config
          </button>
        </div>
        {validatedAt && (
          <p className="text-xs text-emerald-300 mt-3">Validated at {new Date(validatedAt).toLocaleString()}</p>
        )}
      </div>

      <div className="mt-8">
        <h3 className="text-lg font-semibold mb-3">Interview Stages</h3>
        <p className="text-xs text-slate-300 mb-3">These stages define the ordered steps the AI must follow during the interview.</p>
        <div className="space-y-2 mb-4">
          {stages.map((stage, index) => (
            <div key={`${index}-${stage.name}`} className="flex items-center gap-3">
              <span className="w-8 text-sm text-slate-300">{index + 1}.</span>
              <input
                type="text"
                value={stage.name}
                onChange={e => updateStage(index, e.target.value)}
                className="flex-1 bg-[#1E293B] border border-slate-600 rounded-lg px-3 py-2 text-[#E2E8F0] text-sm focus:outline-none"
              />
              <button onClick={() => removeStage(index)} className="text-red-400 hover:text-red-600">
                X
              </button>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={newStage}
            onChange={e => setNewStage(e.target.value)}
            placeholder="New interview stage"
            className="flex-1 bg-[#1E293B] border border-slate-600 rounded-lg px-3 py-2 text-[#E2E8F0] text-sm focus:outline-none"
          />
          <button
            onClick={addStage}
            className="px-4 py-2 bg-transparent border border-slate-600 rounded-lg hover:bg-slate-700 text-[#E2E8F0] text-sm"
          >
            Add Stage
          </button>
        </div>
      </div>
    </div>
  );
};

export default MentorConfig;