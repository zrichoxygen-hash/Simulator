import React, { useEffect, useState } from 'react';

type Criterion = { name: string; coefficient: number };
type InterviewStage = { name: string };
type FrequencyLevel = 'never' | 'low' | 'medium' | 'high';
type ToneOption = 'direct-exigeant' | 'narratif-immersif' | 'technique-froid' | 'mix-narratif-technique';
type StructureOption = 'paragraph-question' | 'two-paragraph-question' | 'paragraph-table-question' | 'libre';
type FlowPresetKey = 'entreprise-defaut' | 'jury-investisseur-dur' | 'client-industriel-sceptique';

type SimulationFlowConfig = {
  persona: string;
  tone: ToneOption;
  responseStructure: StructureOption;
  clarificationMode: 'recentrer-details';
  metaPolicy: 'refus-sanction-retour';
  visuals: {
    mermaid: FrequencyLevel;
    tables: FrequencyLevel;
    statistics: FrequencyLevel;
  };
  adminPriority: 'absolute';
};

type FlowPreset = {
  key: FlowPresetKey;
  label: string;
  description: string;
  config: SimulationFlowConfig;
};

type ConversationSnapshot = {
  script_reference?: string | null;
  criteria_labels?: string[] | null;
  criteria_coefficients?: number[] | null;
  current_stage?: string | null;
};

type SavedConfigurationVersion = {
  id: number;
  config_label?: string | null;
  script_reference: string;
  criteria: Criterion[];
  stages: InterviewStage[];
  flow_config: SimulationFlowConfig;
  validated_at: string;
  created_at: string;
};

const CRITERIA_STORAGE_KEY = 'mentor-evaluation-criteria-v1';
const SCRIPT_STORAGE_KEY = 'mentor-script-reference-v1';
const STAGES_STORAGE_KEY = 'mentor-interview-stages-v1';
const VALIDATED_CONFIG_KEY = 'mentor-validated-config-v1';
const FLOW_CONFIG_STORAGE_KEY = 'mentor-simulation-flow-config-v1';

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

const DEFAULT_FLOW_CONFIG: SimulationFlowConfig = {
  persona: 'Evaluateur IA strict de simulation',
  tone: 'direct-exigeant',
  responseStructure: 'paragraph-question',
  clarificationMode: 'recentrer-details',
  metaPolicy: 'refus-sanction-retour',
  visuals: {
    mermaid: 'low',
    tables: 'medium',
    statistics: 'low'
  },
  adminPriority: 'absolute'
};

const FLOW_PRESETS: FlowPreset[] = [
  {
    key: 'entreprise-defaut',
    label: 'Entreprise par defaut',
    description: 'Cadre sobre, exigeant, utile pour la plupart des simulations generalistes.',
    config: {
      persona: 'Evaluateur IA strict de simulation',
      tone: 'direct-exigeant',
      responseStructure: 'paragraph-question',
      clarificationMode: 'recentrer-details',
      metaPolicy: 'refus-sanction-retour',
      visuals: {
        mermaid: 'low',
        tables: 'medium',
        statistics: 'low'
      },
      adminPriority: 'absolute'
    }
  },
  {
    key: 'jury-investisseur-dur',
    label: 'Jury investisseur dur',
    description: 'Posture sceptique, arbitrages, traction, risque et viabilite financiere.',
    config: {
      persona: 'Jury d\'investissement sceptique qui cherche les angles morts, les seuils de preuve et les arbitrages economiques reels',
      tone: 'mix-narratif-technique',
      responseStructure: 'paragraph-table-question',
      clarificationMode: 'recentrer-details',
      metaPolicy: 'refus-sanction-retour',
      visuals: {
        mermaid: 'low',
        tables: 'high',
        statistics: 'medium'
      },
      adminPriority: 'absolute'
    }
  },
  {
    key: 'client-industriel-sceptique',
    label: 'Client industriel sceptique',
    description: 'Orientation terrain, contraintes operationnelles, integration, ROI et robustesse.',
    config: {
      persona: 'Responsable industriel sceptique qui evalue la faisabilite operationnelle, l integration, les contraintes terrain et le retour sur investissement',
      tone: 'technique-froid',
      responseStructure: 'two-paragraph-question',
      clarificationMode: 'recentrer-details',
      metaPolicy: 'refus-sanction-retour',
      visuals: {
        mermaid: 'medium',
        tables: 'medium',
        statistics: 'high'
      },
      adminPriority: 'absolute'
    }
  }
];

function normalizeFrequencyLevel(value: unknown, fallback: FrequencyLevel): FrequencyLevel {
  return value === 'never' || value === 'low' || value === 'medium' || value === 'high' ? value : fallback;
}

function normalizeTone(value: unknown): ToneOption {
  return value === 'direct-exigeant' || value === 'narratif-immersif' || value === 'technique-froid' || value === 'mix-narratif-technique'
    ? value
    : DEFAULT_FLOW_CONFIG.tone;
}

function normalizeStructure(value: unknown): StructureOption {
  return value === 'paragraph-question' || value === 'two-paragraph-question' || value === 'paragraph-table-question' || value === 'libre'
    ? value
    : DEFAULT_FLOW_CONFIG.responseStructure;
}

function loadFlowConfig(): SimulationFlowConfig {
  if (typeof window === 'undefined') {
    return DEFAULT_FLOW_CONFIG;
  }

  try {
    const raw = window.localStorage.getItem(FLOW_CONFIG_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_FLOW_CONFIG;
    }

    const parsed = JSON.parse(raw) as Partial<SimulationFlowConfig>;
    return {
      persona: typeof parsed.persona === 'string' && parsed.persona.trim() ? parsed.persona.trim() : DEFAULT_FLOW_CONFIG.persona,
      tone: normalizeTone(parsed.tone),
      responseStructure: normalizeStructure(parsed.responseStructure),
      clarificationMode: 'recentrer-details',
      metaPolicy: 'refus-sanction-retour',
      visuals: {
        mermaid: normalizeFrequencyLevel(parsed.visuals?.mermaid, DEFAULT_FLOW_CONFIG.visuals.mermaid),
        tables: normalizeFrequencyLevel(parsed.visuals?.tables, DEFAULT_FLOW_CONFIG.visuals.tables),
        statistics: normalizeFrequencyLevel(parsed.visuals?.statistics, DEFAULT_FLOW_CONFIG.visuals.statistics)
      },
      adminPriority: 'absolute'
    };
  } catch {
    return DEFAULT_FLOW_CONFIG;
  }
}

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

function loadValidatedConfiguration(): { configurationId: number | null; scriptReference: string; criteria: Criterion[]; stages: InterviewStage[]; flowConfig: SimulationFlowConfig; validatedAt: string } | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(VALIDATED_CONFIG_KEY);
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as {
      configurationId?: unknown;
      scriptReference?: unknown;
      criteria?: Array<{ name?: unknown; score?: unknown; coefficient?: unknown }>;
      stages?: Array<{ name?: unknown }>;
      flowConfig?: Partial<SimulationFlowConfig>;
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
      configurationId: Number.isFinite(parsed.configurationId) ? Number(parsed.configurationId) : null,
      flowConfig: parsed.flowConfig
        ? {
            persona: typeof parsed.flowConfig.persona === 'string' && parsed.flowConfig.persona.trim()
              ? parsed.flowConfig.persona.trim()
              : DEFAULT_FLOW_CONFIG.persona,
            tone: normalizeTone(parsed.flowConfig.tone),
            responseStructure: normalizeStructure(parsed.flowConfig.responseStructure),
            clarificationMode: 'recentrer-details',
            metaPolicy: 'refus-sanction-retour',
            visuals: {
              mermaid: normalizeFrequencyLevel(parsed.flowConfig.visuals?.mermaid, DEFAULT_FLOW_CONFIG.visuals.mermaid),
              tables: normalizeFrequencyLevel(parsed.flowConfig.visuals?.tables, DEFAULT_FLOW_CONFIG.visuals.tables),
              statistics: normalizeFrequencyLevel(parsed.flowConfig.visuals?.statistics, DEFAULT_FLOW_CONFIG.visuals.statistics)
            },
            adminPriority: 'absolute'
          }
        : loadFlowConfig(),
      validatedAt: typeof parsed.validatedAt === 'string' ? parsed.validatedAt : ''
    };
  } catch {
    return null;
  }
}

async function fetchLatestConfigFromSupabase(): Promise<{
  scriptReference: string;
  criteria: Criterion[];
  stages: InterviewStage[];
} | null> {
  try {
    const response = await fetch('/api/admin/conversations?limit=100');
    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as { conversations?: ConversationSnapshot[] };
    const rows = Array.isArray(data.conversations) ? data.conversations : [];
    if (rows.length === 0) {
      return null;
    }

    const rowWithConfig = rows.find(
      row =>
        (typeof row.script_reference === 'string' && row.script_reference.trim().length > 0) ||
        (Array.isArray(row.criteria_labels) && row.criteria_labels.length > 0)
    );

    if (!rowWithConfig) {
      return null;
    }

    const criteria = Array.isArray(rowWithConfig.criteria_labels)
      ? rowWithConfig.criteria_labels
          .map((label, index) => ({
            name: typeof label === 'string' ? label.trim() : '',
            coefficient:
              Array.isArray(rowWithConfig.criteria_coefficients) && Number.isFinite(rowWithConfig.criteria_coefficients[index])
                ? Number(rowWithConfig.criteria_coefficients[index])
                : 100
          }))
          .filter(item => item.name.length > 0)
      : [];

    const orderedStages = rows
      .slice()
      .reverse()
      .map(row => (typeof row.current_stage === 'string' ? row.current_stage.trim() : ''))
      .filter(Boolean)
      .filter((stage, index, arr) => arr.indexOf(stage) === index)
      .map(name => ({ name }));

    const scriptReference =
      typeof rowWithConfig.script_reference === 'string' && rowWithConfig.script_reference.trim()
        ? rowWithConfig.script_reference.trim()
        : '';

    if (!scriptReference && criteria.length === 0) {
      return null;
    }

    return {
      scriptReference,
      criteria: criteria.length > 0 ? criteria : DEFAULT_CRITERIA,
      stages: orderedStages.length > 0 ? orderedStages : DEFAULT_STAGES
    };
  } catch {
    return null;
  }
}

async function fetchSavedConfigurations(limit = 20): Promise<SavedConfigurationVersion[]> {
  try {
    const response = await fetch(`/api/admin/configurations?limit=${limit}`);
    if (!response.ok) {
      return [];
    }

    const data = (await response.json()) as { configurations?: SavedConfigurationVersion[] };
    return Array.isArray(data.configurations) ? data.configurations : [];
  } catch {
    return [];
  }
}

async function persistConfigurationVersion(payload: {
  configLabel: string;
  scriptReference: string;
  criteria: Criterion[];
  stages: InterviewStage[];
  flowConfig: SimulationFlowConfig;
  validatedAt: string;
}): Promise<{ ok: boolean; configurationId?: number; error?: string }> {
  try {
    const response = await fetch('/api/admin/configurations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: data.error || 'Erreur de sauvegarde Supabase' };
    }

    const data = (await response.json()) as { configuration?: { id?: unknown } };
    const configurationId = Number.isFinite(data?.configuration?.id) ? Number(data.configuration.id) : undefined;

    return { ok: true, configurationId };
  } catch {
    return { ok: false, error: 'Erreur reseau pendant la sauvegarde Supabase' };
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
  const [flowConfig, setFlowConfig] = useState<SimulationFlowConfig>(DEFAULT_FLOW_CONFIG);
  const [selectedFlowPreset, setSelectedFlowPreset] = useState<FlowPresetKey>('entreprise-defaut');
  const [validatedAt, setValidatedAt] = useState<string>('');
  const [isHydrated, setIsHydrated] = useState(false);
  const [restoreNotice, setRestoreNotice] = useState<string>('');
  const [configLabel, setConfigLabel] = useState<string>('');
  const [savedConfigs, setSavedConfigs] = useState<SavedConfigurationVersion[]>([]);
  const [isLoadingSavedConfigs, setIsLoadingSavedConfigs] = useState<boolean>(false);
  const [isSavingConfig, setIsSavingConfig] = useState<boolean>(false);
  const [saveNotice, setSaveNotice] = useState<string>('');
  const [selectedSavedConfigId, setSelectedSavedConfigId] = useState<number | null>(null);
  const [loadNotice, setLoadNotice] = useState<string>('');
  const [activeConfigurationId, setActiveConfigurationId] = useState<number | null>(null);

  const reloadSavedConfigurations = async () => {
    setIsLoadingSavedConfigs(true);
    const rows = await fetchSavedConfigurations(20);
    setSavedConfigs(rows);
    setIsLoadingSavedConfigs(false);

    if (rows.length > 0) {
      setSelectedSavedConfigId(prev => prev ?? rows[0].id);
      setLoadNotice(`Configurations Supabase chargees (${rows.length} version(s)).`);
      return;
    }

    setSelectedSavedConfigId(null);
    setLoadNotice('Aucune configuration Supabase chargee. Verifie la table et les droits Supabase.');
  };

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const initialize = async () => {
      const validated = loadValidatedConfiguration();
      if (validated) {
        setPrompt(validated.scriptReference || loadScriptReference(defaultPrompt));
        setCriteria(validated.criteria.length > 0 ? validated.criteria : loadCriteria());
        setStages(validated.stages.length > 0 ? validated.stages : loadStages());
        setFlowConfig(validated.flowConfig);
        setActiveConfigurationId(validated.configurationId);
        const matchedPreset = FLOW_PRESETS.find(preset => JSON.stringify(preset.config) === JSON.stringify(validated.flowConfig));
        setSelectedFlowPreset(matchedPreset?.key ?? 'entreprise-defaut');
        setValidatedAt(validated.validatedAt);
        setIsHydrated(true);
        return;
      }

      const localPrompt = loadScriptReference(defaultPrompt);
      const localCriteria = loadCriteria();
      const localStages = loadStages();
      const localFlowConfig = loadFlowConfig();

      setPrompt(localPrompt);
      setCriteria(localCriteria);
      setStages(localStages);
      setFlowConfig(localFlowConfig);
      const matchedPreset = FLOW_PRESETS.find(preset => JSON.stringify(preset.config) === JSON.stringify(localFlowConfig));
      setSelectedFlowPreset(matchedPreset?.key ?? 'entreprise-defaut');
      setIsHydrated(true);

      const looksDefault =
        localPrompt === defaultPrompt &&
        localCriteria.length === DEFAULT_CRITERIA.length &&
        localCriteria.every((criterion, index) => criterion.name === DEFAULT_CRITERIA[index].name);

      if (!looksDefault) {
        return;
      }

      const restored = await fetchLatestConfigFromSupabase();
      if (!restored) {
        return;
      }

      const now = new Date().toISOString();
      const payload = {
        configurationId: null,
        scriptReference: restored.scriptReference || localPrompt,
        criteria: restored.criteria,
        stages: restored.stages,
        flowConfig: localFlowConfig,
        validatedAt: now
      };

      setPrompt(payload.scriptReference);
      setCriteria(payload.criteria);
      setStages(payload.stages);
      setActiveConfigurationId(null);
      setValidatedAt(now);
      setRestoreNotice('Configuration admin restauree depuis Supabase (historique des conversations).');

      window.localStorage.setItem(CRITERIA_STORAGE_KEY, JSON.stringify(payload.criteria));
      window.localStorage.setItem(SCRIPT_STORAGE_KEY, payload.scriptReference);
      window.localStorage.setItem(STAGES_STORAGE_KEY, JSON.stringify(payload.stages));
      window.localStorage.setItem(FLOW_CONFIG_STORAGE_KEY, JSON.stringify(payload.flowConfig));
      window.localStorage.setItem(VALIDATED_CONFIG_KEY, JSON.stringify(payload));
      window.dispatchEvent(new CustomEvent('mentor-config-updated', { detail: payload }));
    };

    void initialize();
  }, []);

  useEffect(() => {
    if (!isHydrated || typeof window === 'undefined') {
      return;
    }

    const hydrateSavedConfigs = async () => {
      await reloadSavedConfigurations();
    };

    void hydrateSavedConfigs();
  }, [isHydrated]);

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

  useEffect(() => {
    if (typeof window !== 'undefined' && isHydrated) {
      window.localStorage.setItem(FLOW_CONFIG_STORAGE_KEY, JSON.stringify(flowConfig));
    }
  }, [flowConfig, isHydrated]);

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

  const applyFlowPreset = (presetKey: FlowPresetKey) => {
    const preset = FLOW_PRESETS.find(item => item.key === presetKey);
    if (!preset) {
      return;
    }

    setSelectedFlowPreset(preset.key);
    setFlowConfig(preset.config);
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

  const applyConfigurationSnapshot = (snapshot: {
    configurationId: number | null;
    scriptReference: string;
    criteria: Criterion[];
    stages: InterviewStage[];
    flowConfig: SimulationFlowConfig;
    validatedAt: string;
  }) => {
    if (typeof window === 'undefined') {
      return;
    }

    setPrompt(snapshot.scriptReference);
    setCriteria(snapshot.criteria);
    setStages(snapshot.stages);
    setFlowConfig(snapshot.flowConfig);
    setActiveConfigurationId(snapshot.configurationId);
    const matchedPreset = FLOW_PRESETS.find(preset => JSON.stringify(preset.config) === JSON.stringify(snapshot.flowConfig));
    setSelectedFlowPreset(matchedPreset?.key ?? 'entreprise-defaut');
    setValidatedAt(snapshot.validatedAt);

    window.localStorage.setItem(CRITERIA_STORAGE_KEY, JSON.stringify(snapshot.criteria));
    window.localStorage.setItem(SCRIPT_STORAGE_KEY, snapshot.scriptReference);
    window.localStorage.setItem(STAGES_STORAGE_KEY, JSON.stringify(snapshot.stages));
    window.localStorage.setItem(FLOW_CONFIG_STORAGE_KEY, JSON.stringify(snapshot.flowConfig));
    window.localStorage.setItem(VALIDATED_CONFIG_KEY, JSON.stringify(snapshot));
    window.dispatchEvent(new CustomEvent('mentor-config-updated', { detail: snapshot }));
  };

  const restoreSavedVersion = (version: SavedConfigurationVersion) => {
    const snapshot = {
      configurationId: Number.isFinite(version.id) ? version.id : null,
      scriptReference: version.script_reference,
      criteria: version.criteria,
      stages: version.stages,
      flowConfig: version.flow_config,
      validatedAt: version.validated_at || version.created_at
    };
    applyConfigurationSnapshot(snapshot);
    setRestoreNotice(`Version restauree: ${version.config_label || `Config #${version.id}`}`);
  };

  const loadSelectedSupabaseConfiguration = () => {
    if (selectedSavedConfigId === null) {
      setLoadNotice('Selectionne d abord une configuration Supabase.');
      return;
    }

    const selected = savedConfigs.find(item => item.id === selectedSavedConfigId);
    if (!selected) {
      setLoadNotice('Configuration introuvable dans la liste chargee. Recharge depuis Supabase puis reessaie.');
      return;
    }

    restoreSavedVersion(selected);
    setLoadNotice(`Configuration chargee depuis Supabase: ${selected.config_label || `Config #${selected.id}`}.`);
  };

  const validateConfiguration = async () => {
    if (typeof window === 'undefined') {
      return;
    }

    if (!prompt.trim()) {
      setSaveNotice('Le prompt principal est vide. Ajoute le prompt avant validation.');
      return;
    }

    const cleanCriteria = criteria.filter(item => item.name.trim().length > 0);
    const cleanStages = stages.filter(item => item.name.trim().length > 0);
    if (cleanCriteria.length === 0 || cleanStages.length === 0) {
      setSaveNotice('Ajoute au moins un critere et une etape avant validation.');
      return;
    }

    const now = new Date().toISOString();
    const payload = {
      configurationId: activeConfigurationId,
      scriptReference: prompt.trim(),
      criteria: cleanCriteria,
      stages: cleanStages,
      flowConfig,
      validatedAt: now
    };

    applyConfigurationSnapshot(payload);
    setIsSavingConfig(true);
    setSaveNotice('');

    const saveResult = await persistConfigurationVersion({
      configLabel: configLabel.trim(),
      scriptReference: payload.scriptReference,
      criteria: payload.criteria,
      stages: payload.stages,
      flowConfig: payload.flowConfig,
      validatedAt: payload.validatedAt
    });

    if (!saveResult.ok) {
      setSaveNotice(`Configuration validee localement, mais non enregistree dans Supabase: ${saveResult.error}`);
      setIsSavingConfig(false);
      return;
    }

    if (Number.isFinite(saveResult.configurationId)) {
      setActiveConfigurationId(Number(saveResult.configurationId));
      if (typeof window !== 'undefined') {
        const withId = { ...payload, configurationId: Number(saveResult.configurationId) };
        window.localStorage.setItem(VALIDATED_CONFIG_KEY, JSON.stringify(withId));
        window.dispatchEvent(new CustomEvent('mentor-config-updated', { detail: withId }));
      }
    }

    const rows = await fetchSavedConfigurations(20);
    setSavedConfigs(rows);
    setSaveNotice('Configuration validee et enregistree dans Supabase.');
    setIsSavingConfig(false);
  };

  return (
    <div className="bg-[#334155] border border-slate-700 rounded-2xl shadow-2xl backdrop-blur p-6">
      <h2 className="text-xl font-semibold mb-4">Simulator Configuration</h2>
      <div className="mb-6">
        <label className="block text-sm mb-2">Master System Prompt</label>
        <textarea
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          className="w-full h-32 bg-[#1E293B] border border-slate-600 rounded-xl p-3 text-[#E2E8F0] font-mono text-sm resize-none focus:outline-none"
        />
      </div>

      <div className="mb-8 rounded-xl border border-emerald-700/60 bg-emerald-900/20 p-4">
        <h3 className="text-lg font-semibold mb-2">Validation de la configuration</h3>
        <p className="text-xs text-slate-300 mb-3">Valide la config active et sauvegarde une version horodatee dans Supabase pour pouvoir la restaurer plus tard.</p>
        <div className="flex flex-col md:flex-row gap-2 md:items-center">
          <input
            type="text"
            value={configLabel}
            onChange={e => setConfigLabel(e.target.value)}
            placeholder="Nom de version (optionnel), ex: Sprint jury S12"
            className="flex-1 bg-[#1E293B] border border-slate-600 rounded-lg px-3 py-2 text-[#E2E8F0] text-sm focus:outline-none"
          />
          <button
            onClick={() => void validateConfiguration()}
            disabled={isSavingConfig}
            className="px-4 py-2 bg-emerald-600/30 border border-emerald-400 rounded-lg hover:bg-emerald-600/40 disabled:opacity-60 text-[#E2E8F0] text-sm"
          >
            {isSavingConfig ? 'Validation en cours...' : 'Valider la configuration'}
          </button>
        </div>
        {validatedAt && (
          <p className="text-xs text-emerald-300 mt-3">Derniere validation locale: {new Date(validatedAt).toLocaleString()}</p>
        )}
        {activeConfigurationId !== null && (
          <p className="text-xs text-cyan-300 mt-1">Configuration ID active: {activeConfigurationId}</p>
        )}
        {saveNotice && (
          <p className="text-xs text-cyan-300 mt-2">{saveNotice}</p>
        )}
      </div>

      <div className="mb-8">
        <h3 className="text-lg font-semibold mb-3">Simulation Flow Configuration</h3>
        <p className="text-xs text-slate-300 mb-3">Admin controls this block: persona, tone, response structure and visual frequency. These settings drive role and posture in the simulation.</p>
        <div className="mb-4 rounded-xl border border-slate-700 bg-[#1E293B] p-4">
          <label className="block text-xs mb-2 text-slate-300">Preset de flow</label>
          <div className="flex flex-col md:flex-row gap-3 md:items-center">
            <select
              value={selectedFlowPreset}
              onChange={e => applyFlowPreset(e.target.value as FlowPresetKey)}
              className="md:w-[320px] bg-[#0F172A] border border-slate-600 rounded-lg px-3 py-2 text-[#E2E8F0] text-sm focus:outline-none"
            >
              {FLOW_PRESETS.map(preset => (
                <option key={preset.key} value={preset.key}>{preset.label}</option>
              ))}
            </select>
            <p className="text-xs text-cyan-300">
              {FLOW_PRESETS.find(preset => preset.key === selectedFlowPreset)?.description ?? ''}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
          <div>
            <label className="block text-xs mb-1 text-slate-300">Persona (zone de texte)</label>
            <textarea
              value={flowConfig.persona}
              onChange={e => setFlowConfig(prev => ({ ...prev, persona: e.target.value }))}
              className="w-full h-24 bg-[#1E293B] border border-slate-600 rounded-lg px-3 py-2 text-[#E2E8F0] text-sm focus:outline-none"
            />
          </div>
          <div className="space-y-2">
            <div>
              <label className="block text-xs mb-1 text-slate-300">Tone (liste deroulante)</label>
              <select
                value={flowConfig.tone}
                onChange={e => setFlowConfig(prev => ({ ...prev, tone: normalizeTone(e.target.value) }))}
                className="w-full bg-[#1E293B] border border-slate-600 rounded-lg px-3 py-2 text-[#E2E8F0] text-sm focus:outline-none"
              >
                <option value="direct-exigeant">Direct et exigeant</option>
                <option value="narratif-immersif">Narratif immersif</option>
                <option value="technique-froid">Technique froid</option>
                <option value="mix-narratif-technique">Mix narratif + technique</option>
              </select>
            </div>
            <div>
              <label className="block text-xs mb-1 text-slate-300">Response structure</label>
              <select
                value={flowConfig.responseStructure}
                onChange={e => setFlowConfig(prev => ({ ...prev, responseStructure: normalizeStructure(e.target.value) }))}
                className="w-full bg-[#1E293B] border border-slate-600 rounded-lg px-3 py-2 text-[#E2E8F0] text-sm focus:outline-none"
              >
                <option value="paragraph-question">1 paragraphe + 1 question</option>
                <option value="two-paragraph-question">2 paragraphes + 1 question</option>
                <option value="paragraph-table-question">Paragraphe + tableau si utile + question</option>
                <option value="libre">Libre mais coherent</option>
              </select>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs mb-1 text-slate-300">Frequence Mermaid</label>
            <select
              value={flowConfig.visuals.mermaid}
              onChange={e => setFlowConfig(prev => ({ ...prev, visuals: { ...prev.visuals, mermaid: normalizeFrequencyLevel(e.target.value, prev.visuals.mermaid) } }))}
              className="w-full bg-[#1E293B] border border-slate-600 rounded-lg px-3 py-2 text-[#E2E8F0] text-sm focus:outline-none"
            >
              <option value="never">Jamais</option>
              <option value="low">Faible</option>
              <option value="medium">Moyenne</option>
              <option value="high">Elevee</option>
            </select>
          </div>
          <div>
            <label className="block text-xs mb-1 text-slate-300">Frequence tableaux</label>
            <select
              value={flowConfig.visuals.tables}
              onChange={e => setFlowConfig(prev => ({ ...prev, visuals: { ...prev.visuals, tables: normalizeFrequencyLevel(e.target.value, prev.visuals.tables) } }))}
              className="w-full bg-[#1E293B] border border-slate-600 rounded-lg px-3 py-2 text-[#E2E8F0] text-sm focus:outline-none"
            >
              <option value="never">Jamais</option>
              <option value="low">Faible</option>
              <option value="medium">Moyenne</option>
              <option value="high">Elevee</option>
            </select>
          </div>
          <div>
            <label className="block text-xs mb-1 text-slate-300">Frequence statistiques</label>
            <select
              value={flowConfig.visuals.statistics}
              onChange={e => setFlowConfig(prev => ({ ...prev, visuals: { ...prev.visuals, statistics: normalizeFrequencyLevel(e.target.value, prev.visuals.statistics) } }))}
              className="w-full bg-[#1E293B] border border-slate-600 rounded-lg px-3 py-2 text-[#E2E8F0] text-sm focus:outline-none"
            >
              <option value="never">Jamais</option>
              <option value="low">Faible</option>
              <option value="medium">Moyenne</option>
              <option value="high">Elevee</option>
            </select>
          </div>
        </div>
        <p className="text-xs text-amber-300 mt-2">Priorite admin: 100% (les consignes admin priment en cas de contradiction).</p>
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
        </div>
        {restoreNotice && (
          <p className="text-xs text-cyan-300 mt-2">{restoreNotice}</p>
        )}
      </div>

      <div className="mt-8">
        <h3 className="text-lg font-semibold mb-3">Historique des configurations (Supabase)</h3>
        <div className="mb-3 rounded-lg border border-slate-700 bg-[#1E293B] p-3">
          <p className="text-xs text-slate-300 mb-2">Chargement manuel depuis Supabase</p>
          <div className="flex flex-col md:flex-row gap-2 md:items-center">
            <button
              onClick={() => void reloadSavedConfigurations()}
              disabled={isLoadingSavedConfigs}
              className="px-3 py-2 text-xs bg-slate-700 border border-slate-500 rounded-md hover:bg-slate-600 disabled:opacity-60 text-slate-100"
            >
              {isLoadingSavedConfigs ? 'Chargement...' : 'Charger depuis Supabase'}
            </button>
            <select
              value={selectedSavedConfigId ?? ''}
              onChange={e => setSelectedSavedConfigId(e.target.value ? Number(e.target.value) : null)}
              className="flex-1 bg-[#0F172A] border border-slate-600 rounded-lg px-3 py-2 text-[#E2E8F0] text-xs focus:outline-none"
            >
              <option value="">Selectionner une configuration</option>
              {savedConfigs.map(version => (
                <option key={version.id} value={version.id}>
                  {`${version.config_label || `Config #${version.id}`} - ${new Date(version.validated_at || version.created_at).toLocaleString()}`}
                </option>
              ))}
            </select>
            <button
              onClick={loadSelectedSupabaseConfiguration}
              disabled={savedConfigs.length === 0}
              className="px-3 py-2 text-xs bg-cyan-700/40 border border-cyan-500 rounded-md hover:bg-cyan-700/60 disabled:opacity-60 text-slate-100"
            >
              Appliquer la selection
            </button>
          </div>
          {loadNotice && <p className="text-xs text-cyan-300 mt-2">{loadNotice}</p>}
        </div>
        {isLoadingSavedConfigs ? (
          <p className="text-xs text-slate-300">Chargement des versions...</p>
        ) : savedConfigs.length === 0 ? (
          <p className="text-xs text-slate-300">Aucune version sauvegardee pour le moment.</p>
        ) : (
          <div className="space-y-2 max-h-48 overflow-auto pr-1">
            {savedConfigs.map(version => (
              <div key={version.id} className="rounded-lg border border-slate-700 bg-[#1E293B] px-3 py-2">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                  <div>
                    <p className="text-sm text-slate-100">{version.config_label || `Config #${version.id}`}</p>
                    <p className="text-xs text-slate-300">
                      Validee: {new Date(version.validated_at || version.created_at).toLocaleString()} |
                      Criteres: {version.criteria.length} | Etapes: {version.stages.length}
                    </p>
                  </div>
                  <button
                    onClick={() => restoreSavedVersion(version)}
                    className="px-3 py-1.5 text-xs bg-slate-700 border border-slate-500 rounded-md hover:bg-slate-600 text-slate-100"
                  >
                    Restaurer cette version
                  </button>
                </div>
              </div>
            ))}
          </div>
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