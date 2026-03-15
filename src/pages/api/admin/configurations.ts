import type { NextApiRequest, NextApiResponse } from 'next';

type Criterion = { name: string; coefficient: number };
type InterviewStage = { name: string };

type FrequencyLevel = 'never' | 'low' | 'medium' | 'high';
type ToneOption = 'direct-exigeant' | 'narratif-immersif' | 'technique-froid' | 'mix-narratif-technique';
type StructureOption = 'paragraph-question' | 'two-paragraph-question' | 'paragraph-table-question' | 'libre';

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

type ConfigurationVersionRow = {
  id: number;
  config_label: string | null;
  script_reference: string;
  criteria: Criterion[];
  stages: InterviewStage[];
  flow_config: SimulationFlowConfig;
  validated_at: string;
  created_at: string;
};

type ConfigurationsResponse = {
  configurations: ConfigurationVersionRow[];
};

type PostConfigurationBody = {
  configLabel?: string;
  scriptReference?: string;
  criteria?: Array<{ name?: unknown; coefficient?: unknown; score?: unknown }>;
  stages?: Array<{ name?: unknown }>;
  flowConfig?: Partial<SimulationFlowConfig>;
  validatedAt?: string;
};

const DEFAULT_FLOW_CONFIG: SimulationFlowConfig = {
  persona: 'Evaluateur IA strict de simulation d\'innovation',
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

function readEnv(...keys: string[]): string {
  for (const key of keys) {
    const value = process.env[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  return '';
}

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

function normalizeCriteria(
  criteria: Array<{ name?: unknown; coefficient?: unknown; score?: unknown }> | undefined
): Criterion[] {
  if (!Array.isArray(criteria)) {
    return [];
  }

  return criteria
    .map(item => ({
      name: typeof item?.name === 'string' ? item.name.trim() : '',
      coefficient: Number.isFinite(item?.coefficient)
        ? Number(item.coefficient)
        : Number.isFinite(item?.score)
          ? Number(item.score)
          : 100
    }))
    .filter(item => item.name.length > 0);
}

function normalizeStages(stages: Array<{ name?: unknown }> | undefined): InterviewStage[] {
  if (!Array.isArray(stages)) {
    return [];
  }

  return stages
    .map(item => ({ name: typeof item?.name === 'string' ? item.name.trim() : '' }))
    .filter(item => item.name.length > 0);
}

function normalizeFlowConfig(raw: Partial<SimulationFlowConfig> | undefined): SimulationFlowConfig {
  return {
    persona: typeof raw?.persona === 'string' && raw.persona.trim() ? raw.persona.trim() : DEFAULT_FLOW_CONFIG.persona,
    tone: normalizeTone(raw?.tone),
    responseStructure: normalizeStructure(raw?.responseStructure),
    clarificationMode: 'recentrer-details',
    metaPolicy: 'refus-sanction-retour',
    visuals: {
      mermaid: normalizeFrequencyLevel(raw?.visuals?.mermaid, DEFAULT_FLOW_CONFIG.visuals.mermaid),
      tables: normalizeFrequencyLevel(raw?.visuals?.tables, DEFAULT_FLOW_CONFIG.visuals.tables),
      statistics: normalizeFrequencyLevel(raw?.visuals?.statistics, DEFAULT_FLOW_CONFIG.visuals.statistics)
    },
    adminPriority: 'absolute'
  };
}

async function readConfigurations(
  endpoint: string,
  key: string
): Promise<ConfigurationVersionRow[]> {
  const response = await fetch(endpoint, {
    method: 'GET',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`
    }
  });

  if (!response.ok) {
    throw new Error('Failed to fetch configuration versions');
  }

  const rows = (await response.json()) as Array<Record<string, unknown>>;

  return rows.map(row => ({
    id: Number(row.id ?? 0),
    config_label: typeof row.config_label === 'string' ? row.config_label : null,
    script_reference: typeof row.script_reference === 'string' ? row.script_reference : '',
    criteria: Array.isArray(row.criteria)
      ? row.criteria
          .filter((item): item is { name?: unknown; coefficient?: unknown } => typeof item === 'object' && item !== null)
          .map(item => ({
            name: typeof item.name === 'string' ? item.name : '',
            coefficient: Number.isFinite(item.coefficient) ? Number(item.coefficient) : 100
          }))
          .filter(item => item.name.length > 0)
      : [],
    stages: Array.isArray(row.stages)
      ? row.stages
          .filter((item): item is { name?: unknown } => typeof item === 'object' && item !== null)
          .map(item => ({ name: typeof item.name === 'string' ? item.name : '' }))
          .filter(item => item.name.length > 0)
      : [],
    flow_config: normalizeFlowConfig(
      typeof row.flow_config === 'object' && row.flow_config !== null
        ? (row.flow_config as Partial<SimulationFlowConfig>)
        : undefined
    ),
    validated_at:
      typeof row.validated_at === 'string' && row.validated_at.trim() ? row.validated_at : new Date().toISOString(),
    created_at: typeof row.created_at === 'string' && row.created_at.trim() ? row.created_at : new Date().toISOString()
  }));
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ConfigurationsResponse | { configuration?: ConfigurationVersionRow; error?: string }>
) {
  const supabaseUrl = readEnv('SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'EXT_PUBLIC_SUPABASE_URL');
  const supabaseKey = readEnv(
    'SUPABASE_SERVICE_ROLE_KEY',
    'SUPABASE_SECRET_KEY',
    'SUPABASE_ANON_KEY',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY'
  );
  const tableName = readEnv('SUPABASE_CONFIG_TABLE') || 'simulation_config_versions';

  if (!supabaseUrl || !supabaseKey) {
    return res.status(500).json({ error: 'Supabase environment variables are missing' });
  }

  if (req.method === 'GET') {
    const rawLimit = Number.parseInt(String(req.query.limit ?? '20'), 10);
    const limit = Number.isNaN(rawLimit) ? 20 : Math.max(1, Math.min(rawLimit, 200));
    const endpoint = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/${tableName}?select=*&order=created_at.desc&limit=${limit}`;

    try {
      const configurations = await readConfigurations(endpoint, supabaseKey);
      return res.status(200).json({ configurations });
    } catch {
      return res.status(500).json({ error: 'Failed to fetch configuration versions from Supabase' });
    }
  }

  if (req.method === 'POST') {
    const body = (req.body ?? {}) as PostConfigurationBody;
    const scriptReference = typeof body.scriptReference === 'string' ? body.scriptReference.trim() : '';
    const criteria = normalizeCriteria(body.criteria);
    const stages = normalizeStages(body.stages);
    const flowConfig = normalizeFlowConfig(body.flowConfig);
    const configLabel = typeof body.configLabel === 'string' && body.configLabel.trim() ? body.configLabel.trim().slice(0, 120) : null;
    const validatedAt =
      typeof body.validatedAt === 'string' && body.validatedAt.trim() ? body.validatedAt.trim() : new Date().toISOString();

    if (!scriptReference) {
      return res.status(400).json({ error: 'scriptReference is required' });
    }

    const endpoint = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/${tableName}`;

    const payload = {
      config_label: configLabel,
      script_reference: scriptReference,
      criteria,
      stages,
      flow_config: flowConfig,
      validated_at: validatedAt
    };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Prefer: 'return=representation'
        },
        body: JSON.stringify([payload])
      });

      if (!response.ok) {
        return res.status(response.status).json({ error: 'Failed to persist configuration version' });
      }

      const rows = (await response.json()) as Array<Record<string, unknown>>;
      const created = rows[0];
      if (!created) {
        return res.status(500).json({ error: 'Configuration version was not returned by Supabase' });
      }

      const configuration: ConfigurationVersionRow = {
        id: Number(created.id ?? 0),
        config_label: typeof created.config_label === 'string' ? created.config_label : null,
        script_reference: typeof created.script_reference === 'string' ? created.script_reference : scriptReference,
        criteria,
        stages,
        flow_config: flowConfig,
        validated_at:
          typeof created.validated_at === 'string' && created.validated_at.trim()
            ? created.validated_at
            : validatedAt,
        created_at:
          typeof created.created_at === 'string' && created.created_at.trim()
            ? created.created_at
            : new Date().toISOString()
      };

      return res.status(200).json({ configuration });
    } catch {
      return res.status(500).json({ error: 'Unexpected server error while saving configuration version' });
    }
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'Method not allowed' });
}
