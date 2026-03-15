import React, { useEffect, useState } from 'react';
import MessageBubble from './MessageBubble';
import ChatInput from './ChatInput';
import { getSupabaseClient } from '../lib/supabaseClient';

type ChatMessage = {
  sender: 'mentor' | 'user';
  text: string;
};

type ChatApiResponse = {
  reply: string;
  criterionScores: number[];
  criterionExplanations: string[];
  stageName: string;
  starLevel: 1 | 2 | 3;
  evaluationTriggered: boolean;
  stageScore20: number;
  conversationStatus: 'open' | 'completed';
};

type EvaluationCriterion = {
  name: string;
  coefficient: number;
};

type InterviewStage = {
  name: string;
};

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

const CRITERIA_STORAGE_KEY = 'mentor-evaluation-criteria-v1';
const USER_STORAGE_KEY = 'student-user-id-v1';
const SCRIPT_STORAGE_KEY = 'mentor-script-reference-v1';
const STAGES_STORAGE_KEY = 'mentor-interview-stages-v1';
const VALIDATED_CONFIG_KEY = 'mentor-validated-config-v1';
const LIVE_EVALUATION_KEY = 'student-live-evaluation-v1';
const FLOW_CONFIG_STORAGE_KEY = 'mentor-simulation-flow-config-v1';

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
      tone:
        parsed.tone === 'direct-exigeant' || parsed.tone === 'narratif-immersif' || parsed.tone === 'technique-froid' || parsed.tone === 'mix-narratif-technique'
          ? parsed.tone
          : DEFAULT_FLOW_CONFIG.tone,
      responseStructure:
        parsed.responseStructure === 'paragraph-question' || parsed.responseStructure === 'two-paragraph-question' || parsed.responseStructure === 'paragraph-table-question' || parsed.responseStructure === 'libre'
          ? parsed.responseStructure
          : DEFAULT_FLOW_CONFIG.responseStructure,
      clarificationMode: 'recentrer-details',
      metaPolicy: 'refus-sanction-retour',
      visuals: {
        mermaid: parsed.visuals?.mermaid === 'never' || parsed.visuals?.mermaid === 'low' || parsed.visuals?.mermaid === 'medium' || parsed.visuals?.mermaid === 'high'
          ? parsed.visuals.mermaid
          : DEFAULT_FLOW_CONFIG.visuals.mermaid,
        tables: parsed.visuals?.tables === 'never' || parsed.visuals?.tables === 'low' || parsed.visuals?.tables === 'medium' || parsed.visuals?.tables === 'high'
          ? parsed.visuals.tables
          : DEFAULT_FLOW_CONFIG.visuals.tables,
        statistics: parsed.visuals?.statistics === 'never' || parsed.visuals?.statistics === 'low' || parsed.visuals?.statistics === 'medium' || parsed.visuals?.statistics === 'high'
          ? parsed.visuals.statistics
          : DEFAULT_FLOW_CONFIG.visuals.statistics
      },
      adminPriority: 'absolute'
    };
  } catch {
    return DEFAULT_FLOW_CONFIG;
  }
}

function readPreviousLiveScores(): number[] {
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
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
      .map(v => Math.max(0, Math.min(100, Math.round(v))));
  } catch {
    return [];
  }
}

function generateStudentId(): string {
  return `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadCriteria(): EvaluationCriterion[] {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(CRITERIA_STORAGE_KEY);
    if (!raw) {
      return [];
    }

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
}

function loadStages(): InterviewStage[] {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(STAGES_STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw) as Array<{ name?: unknown }>;
    return parsed
      .map(item => ({ name: typeof item?.name === 'string' ? item.name.trim() : '' }))
      .filter(item => item.name.length > 0);
  } catch {
    return [];
  }
}

function loadValidatedConfig(): { criteria: EvaluationCriterion[]; stages: InterviewStage[]; scriptReference: string; flowConfig: SimulationFlowConfig; configurationId: number | null } | null {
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
      criteria?: Array<{ name?: unknown; coefficient?: unknown; score?: unknown }>;
      stages?: Array<{ name?: unknown }>;
      flowConfig?: Partial<SimulationFlowConfig>;
    };

    const criteria = Array.isArray(parsed.criteria)
      ? parsed.criteria
          .map(item => ({
            name: typeof item?.name === 'string' ? item.name.trim() : '',
            coefficient: Number.isFinite(item?.coefficient)
              ? Number(item.coefficient)
              : Number.isFinite(item?.score)
                ? Number(item.score)
                : 100
          }))
          .filter(item => item.name.length > 0)
      : [];

    const stages = Array.isArray(parsed.stages)
      ? parsed.stages
          .map(item => ({ name: typeof item?.name === 'string' ? item.name.trim() : '' }))
          .filter(item => item.name.length > 0)
      : [];

    return {
      criteria,
      stages,
      configurationId: Number.isFinite(parsed.configurationId) ? Number(parsed.configurationId) : null,
      scriptReference: typeof parsed.scriptReference === 'string' ? parsed.scriptReference : '',
      flowConfig: parsed.flowConfig ? loadFlowConfig() : loadFlowConfig()
    };
  } catch {
    return null;
  }
}

const ChatInterface: React.FC = () => {
    // Ajout état pour simulateurs
    const [simulateurs, setSimulateurs] = useState<Array<{ prompt_id: string; titre: string; description: string }>>([]);
    const [selectedPromptId, setSelectedPromptId] = useState<string>('');

    // Charger la liste des simulateurs depuis Supabase
    useEffect(() => {
      const fetchSimulateurs = async () => {
        const supabase = getSupabaseClient();
        const { data, error } = await supabase.from('promptID').select('prompt_id, titre, description');
        if (!error && Array.isArray(data)) {
          setSimulateurs(data);
          if (data.length > 0) setSelectedPromptId(data[0].prompt_id);
        }
      };
      fetchSimulateurs();
    }, []);
  const [conversationId, setConversationId] = useState<string>(
    () => `conv-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );
  const [conversationStartedAt, setConversationStartedAt] = useState<string>(() => new Date().toISOString());
  const [userId, setUserId] = useState<string>('');
  const [criteria, setCriteria] = useState<EvaluationCriterion[]>([]);
  const [stages, setStages] = useState<InterviewStage[]>([]);
  const [scriptReference, setScriptReference] = useState<string>('');
  const [flowConfig, setFlowConfig] = useState<SimulationFlowConfig>(DEFAULT_FLOW_CONFIG);
  const [simulationConfigId, setSimulationConfigId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [conversationStatus, setConversationStatus] = useState<'open' | 'completed'>('open');
  const [currentStageName, setCurrentStageName] = useState<string>('Introduction du projet');
  const [currentStarLevel, setCurrentStarLevel] = useState<1 | 2 | 3>(1);
  const [hasAutoStarted, setHasAutoStarted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const syncConfigFromStorage = () => {
    if (typeof window === 'undefined') {
      return;
    }

    const validated = loadValidatedConfig();
    if (validated) {
      setCriteria(validated.criteria);
      setStages(validated.stages);
      setScriptReference(validated.scriptReference);
      setFlowConfig(validated.flowConfig);
      setSimulationConfigId(validated.configurationId);
      return;
    }

    setCriteria(loadCriteria());
    setStages(loadStages());
    setScriptReference(window.localStorage.getItem(SCRIPT_STORAGE_KEY) ?? '');
    setFlowConfig(loadFlowConfig());
    setSimulationConfigId(null);
  };

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const supabase = getSupabaseClient();

    const syncUserIdFromSession = async () => {
      if (!supabase) {
        const existing = window.localStorage.getItem(USER_STORAGE_KEY);
        if (existing && existing.trim()) {
          setUserId(existing);
          return;
        }

        const newId = generateStudentId();
        window.localStorage.setItem(USER_STORAGE_KEY, newId);
        setUserId(newId);
        return;
      }

      const { data } = await supabase.auth.getSession();
      const sessionUserId = data.session?.user?.id;

      if (sessionUserId) {
        window.localStorage.setItem(USER_STORAGE_KEY, sessionUserId);
        setUserId(sessionUserId);
        return;
      }

      const existing = window.localStorage.getItem(USER_STORAGE_KEY);
      if (existing && existing.trim()) {
        setUserId(existing);
      } else {
        const newId = generateStudentId();
        window.localStorage.setItem(USER_STORAGE_KEY, newId);
        setUserId(newId);
      }
    };

    void syncUserIdFromSession();

    syncConfigFromStorage();

    const onStorage = (event: StorageEvent) => {
      if (
        event.key === VALIDATED_CONFIG_KEY ||
        event.key === CRITERIA_STORAGE_KEY ||
        event.key === SCRIPT_STORAGE_KEY ||
        event.key === STAGES_STORAGE_KEY ||
        event.key === FLOW_CONFIG_STORAGE_KEY
      ) {
        syncConfigFromStorage();
      }
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('mentor-config-updated', syncConfigFromStorage as EventListener);

    const authSubscription = supabase
      ? supabase.auth.onAuthStateChange((_event, session) => {
          const sessionUserId = session?.user?.id;
          if (sessionUserId) {
            window.localStorage.setItem(USER_STORAGE_KEY, sessionUserId);
            setUserId(sessionUserId);
            return;
          }

          const existing = window.localStorage.getItem(USER_STORAGE_KEY);
          if (existing && existing.trim()) {
            setUserId(existing);
            return;
          }

          const newId = generateStudentId();
          window.localStorage.setItem(USER_STORAGE_KEY, newId);
          setUserId(newId);
        })
      : null;

    const timer = window.setInterval(syncConfigFromStorage, 1200);

    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('mentor-config-updated', syncConfigFromStorage as EventListener);
      authSubscription?.data.subscription.unsubscribe();
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const bootConversation = async () => {
      if (hasAutoStarted || isSending || conversationStatus === 'completed' || !userId || messages.length > 0) {
        return;
      }

      setHasAutoStarted(true);
      setIsSending(true);
      setError(null);

      try {
        const response = await fetch('/api/hello', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            conversationId,
            conversationStartedAt,
            userId,
            criteria,
            stages,
            scriptReference,
            simulationConfigId,
            simulationFlowConfig: flowConfig,
            markCompleted: false,
            previousCriterionScores: [],
            message: 'Debute la simulation maintenant.',
            history: []
          })
        });

        if (!response.ok) {
          throw new Error('Unable to initialize mentor conversation.');
        }

        const data = (await response.json()) as ChatApiResponse;
        setMessages([{ sender: 'mentor', text: data.reply }]);
        setConversationStatus(data.conversationStatus === 'completed' ? 'completed' : 'open');
        if (typeof data.stageName === 'string' && data.stageName.trim()) {
          setCurrentStageName(data.stageName.trim());
        }
        if (data.starLevel === 1 || data.starLevel === 2 || data.starLevel === 3) {
          setCurrentStarLevel(data.starLevel);
        }
      } catch {
        setError('Mentor service is unavailable. Please retry.');
      } finally {
        setIsSending(false);
      }
    };

    void bootConversation();
  }, [
    hasAutoStarted,
    isSending,
    conversationStatus,
    userId,
    messages.length,
    conversationId,
    conversationStartedAt,
    criteria,
    stages,
    scriptReference,
    flowConfig,
    simulationConfigId
  ]);

  // Nouvelle logique : communication/simulation via OpenAI, évaluation inchangée
  const sendMessage = async (text: string, markCompleted: boolean) => {
    if (isSending || conversationStatus === 'completed') {
      return;
    }

    setError(null);
    const nextHistory: ChatMessage[] = [...messages, { sender: 'user', text }];
    setMessages(nextHistory);
    setIsSending(true);

    try {
      // Communication/simulation : appel direct à OpenAI avec prompt_id sélectionné
      const response = await fetch('/api/chat/openai', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ message: text, prompt_id: selectedPromptId })
      });

      if (!response.ok) {
        throw new Error('OpenAI service unavailable.');
      }

      const data = await response.json();
      setMessages(prev => [...prev, { sender: 'mentor', text: data.reply }]);
    } catch {
      setError('OpenAI service is unavailable. Please retry.');
    } finally {
      setIsSending(false);
    }
  };

  // L'évaluation reste inchangée (utilise /api/hello)
  const handleValidateAndSend = async (text: string) => {
    if (isSending || conversationStatus === 'completed') {
      return;
    }
    setError(null);
    setIsSending(true);
    try {
      const nextHistory: ChatMessage[] = [...messages, { sender: 'user', text }];
      setMessages(nextHistory);
      const previousCriterionScores = readPreviousLiveScores();
      const response = await fetch('/api/hello', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          conversationId,
          conversationStartedAt,
          userId,
          criteria,
          stages,
          scriptReference,
          simulationConfigId,
          simulationFlowConfig: flowConfig,
          markCompleted: true,
          previousCriterionScores,
          message: text,
          history: nextHistory
        })
      });
      if (!response.ok) {
        throw new Error('Unable to reach mentor service.');
      }
      const data = (await response.json()) as ChatApiResponse;
      setMessages(prev => [...prev, { sender: 'mentor', text: data.reply }]);
      setConversationStatus(data.conversationStatus === 'completed' ? 'completed' : 'open');
      if (typeof data.stageName === 'string' && data.stageName.trim()) {
        setCurrentStageName(data.stageName.trim());
      }
      if (data.starLevel === 1 || data.starLevel === 2 || data.starLevel === 3) {
        setCurrentStarLevel(data.starLevel);
      }
      if (Array.isArray(data.criterionScores)) {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(
            LIVE_EVALUATION_KEY,
            JSON.stringify({
              previousCriterionScores,
              criterionScores: data.criterionScores,
              criterionExplanations: Array.isArray(data.criterionExplanations) ? data.criterionExplanations : [],
              criteria,
              stages,
              flowConfig,
              starLevel: data.starLevel,
              evaluationTriggered: data.evaluationTriggered === true,
              stageScore20: Number.isFinite(data.stageScore20) ? data.stageScore20 : 7,
              conversationStatus: data.conversationStatus === 'completed' ? 'completed' : 'open',
              stageName: data.stageName,
              updatedAt: new Date().toISOString(),
              conversationId
            })
          );
        }
      }
    } catch {
      setError('Mentor service is unavailable. Please retry.');
    } finally {
      setIsSending(false);
    }
  };

  const handleSend = async (text: string) => {
    await sendMessage(text, false);
  };

  const handleNewConversation = () => {
    setConversationId(`conv-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
    setConversationStartedAt(new Date().toISOString());
    setMessages([]);
    setConversationStatus('open');
    setCurrentStageName(stages[0]?.name ?? 'Introduction du projet');
    setCurrentStarLevel(1);
    setHasAutoStarted(false);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(LIVE_EVALUATION_KEY);
    }
    setError(null);
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#1F2937] border border-[#374151] rounded-2xl backdrop-blur-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-semibold text-[#F3F4F6]">Simulation Coach</h2>
        <button
          onClick={handleNewConversation}
          className="px-3 py-1.5 text-xs font-medium rounded-full bg-slate-700 hover:bg-slate-600 text-slate-200 border border-slate-500 transition-colors"
        >
          + Nouvelle conversation
        </button>
      </div>
      {/* Liste déroulante simple pour choisir le simulateur */}
      <div className="mb-4">
        <label className="text-sm text-slate-300 mr-2">Choisir le simulateur :</label>
        <select
          value={selectedPromptId}
          onChange={e => setSelectedPromptId(e.target.value)}
          className="px-2 py-1 rounded bg-slate-700 text-slate-200 border border-slate-500"
        >
          {simulateurs.map(sim => (
            <option key={sim.prompt_id} value={sim.prompt_id}>
              {sim.titre}
            </option>
          ))}
        </select>
        {simulateurs.length > 0 && (
          <div className="mt-1 text-xs text-slate-400">{simulateurs.find(s => s.prompt_id === selectedPromptId)?.description}</div>
        )}
      </div>
      <div className="flex-1 overflow-y-auto space-y-4">
        {messages.map((msg, idx) => (
          <MessageBubble key={idx} sender={msg.sender} text={msg.text} />
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-400">
        Status: <span className={conversationStatus === 'completed' ? 'text-emerald-400 font-medium' : 'text-blue-400 font-medium'}>{conversationStatus}</span>
      </p>
      <p className="mt-1 text-xs text-slate-400">
        Etape active: <span className="text-cyan-300 font-medium">{currentStageName}</span> | Niveau: <span className="text-amber-300 font-medium">{currentStageName.toLowerCase().includes('introduction') ? 'Intro' : `${currentStarLevel}★`}</span>
      </p>
      {error && <p className="mt-3 text-sm text-red-300">{error}</p>}
      <ChatInput
        onSubmit={handleSend}
        onValidateSubmit={handleValidateAndSend}
        disabled={isSending}
        completed={conversationStatus === 'completed'}
        stageName={currentStageName}
        starLevel={currentStarLevel}
      />
    </div>
  );
};

export default ChatInterface;