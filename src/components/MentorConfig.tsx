import React, { useEffect, useState } from 'react';

type Criterion = { name: string; coefficient: number };

const CRITERIA_STORAGE_KEY = 'mentor-evaluation-criteria-v1';
const SCRIPT_STORAGE_KEY = 'mentor-script-reference-v1';
const VALIDATED_CONFIG_KEY = 'mentor-validated-config-v1';

const DEFAULT_CRITERIA: Criterion[] = [
  { name: 'Methodology Application (SCAMPER)', coefficient: 100 },
  { name: 'Method Application, (Prototype)', coefficient: 100 },
  { name: 'Structural Application (Pitch)', coefficient: 100 }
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

const MentorConfig: React.FC = () => {
  const defaultPrompt = `Modular solar charger concept. We are monetizing this modular solar
charger.
Validate this phase I need to apply the SCAMPER method. Start by
describing how you could 'Substitute' a key component. I am evaluating
your structural thinking now.
We'll focus on compatibility and sustainable materials, offering a longer
lifecycle.`;
  const [prompt, setPrompt] = useState(() => loadScriptReference(defaultPrompt));
  const [criteria, setCriteria] = useState<Criterion[]>(() => loadCriteria());
  const [newCriterion, setNewCriterion] = useState('');
  const [validatedAt, setValidatedAt] = useState<string>('');

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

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
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(CRITERIA_STORAGE_KEY, JSON.stringify(criteria));
    }
  }, [criteria]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(SCRIPT_STORAGE_KEY, prompt);
    }
  }, [prompt]);

  const addCriterion = () => {
    if (newCriterion.trim()) {
      setCriteria(prev => [...prev, { name: newCriterion.trim(), coefficient: 100 }]);
      setNewCriterion('');
    }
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
      validatedAt: now
    };

    window.localStorage.setItem(VALIDATED_CONFIG_KEY, JSON.stringify(payload));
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
    </div>
  );
};

export default MentorConfig;