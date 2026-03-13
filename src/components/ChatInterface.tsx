import React, { useEffect, useState } from 'react';
import MessageBubble from './MessageBubble';
import ChatInput from './ChatInput';

type ChatMessage = {
  sender: 'mentor' | 'user';
  text: string;
};

type ChatApiResponse = {
  reply: string;
  criterionScores: number[];
};

type EvaluationCriterion = {
  name: string;
  coefficient: number;
};

const CRITERIA_STORAGE_KEY = 'mentor-evaluation-criteria-v1';
const USER_STORAGE_KEY = 'student-user-id-v1';
const SCRIPT_STORAGE_KEY = 'mentor-script-reference-v1';
const VALIDATED_CONFIG_KEY = 'mentor-validated-config-v1';
const LIVE_EVALUATION_KEY = 'student-live-evaluation-v1';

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

function loadValidatedConfig(): { criteria: EvaluationCriterion[]; scriptReference: string } | null {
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
      criteria?: Array<{ name?: unknown; coefficient?: unknown; score?: unknown }>;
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

    return {
      criteria,
      scriptReference: typeof parsed.scriptReference === 'string' ? parsed.scriptReference : ''
    };
  } catch {
    return null;
  }
}

const ChatInterface: React.FC = () => {
  const [conversationId, setConversationId] = useState<string>(
    () => `conv-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );
  const [conversationStartedAt, setConversationStartedAt] = useState<string>(() => new Date().toISOString());
  const [userId, setUserId] = useState<string>('');
  const [criteria, setCriteria] = useState<EvaluationCriterion[]>([]);
  const [scriptReference, setScriptReference] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [conversationStatus, setConversationStatus] = useState<'open' | 'completed'>('open');
  const [error, setError] = useState<string | null>(null);

  const syncConfigFromStorage = () => {
    if (typeof window === 'undefined') {
      return;
    }

    const validated = loadValidatedConfig();
    if (validated) {
      setCriteria(validated.criteria);
      setScriptReference(validated.scriptReference);
      return;
    }

    setCriteria(loadCriteria());
    setScriptReference(window.localStorage.getItem(SCRIPT_STORAGE_KEY) ?? '');
  };

  useEffect(() => {
    if (typeof window === 'undefined') {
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

    syncConfigFromStorage();

    const onStorage = (event: StorageEvent) => {
      if (
        event.key === VALIDATED_CONFIG_KEY ||
        event.key === CRITERIA_STORAGE_KEY ||
        event.key === SCRIPT_STORAGE_KEY
      ) {
        syncConfigFromStorage();
      }
    };

    window.addEventListener('storage', onStorage);
    const timer = window.setInterval(syncConfigFromStorage, 1200);

    return () => {
      window.removeEventListener('storage', onStorage);
      window.clearInterval(timer);
    };
  }, []);

  const sendMessage = async (text: string, markCompleted: boolean) => {
    if (isSending || conversationStatus === 'completed') {
      return;
    }

    setError(null);
    const nextHistory: ChatMessage[] = [...messages, { sender: 'user', text }];
    setMessages(nextHistory);
    setIsSending(true);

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
          scriptReference,
          markCompleted,
          message: text,
          history: nextHistory
        })
      });

      if (!response.ok) {
        throw new Error('Unable to reach mentor service.');
      }

      const data = (await response.json()) as ChatApiResponse;
      setMessages(prev => [...prev, { sender: 'mentor', text: data.reply }]);
      if (Array.isArray(data.criterionScores)) {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(
            LIVE_EVALUATION_KEY,
            JSON.stringify({
              criterionScores: data.criterionScores,
              criteria,
              updatedAt: new Date().toISOString(),
              conversationId
            })
          );
        }
          }
      setConversationStatus(markCompleted ? 'completed' : 'open');
    } catch {
      setError('Mentor service is unavailable. Please retry.');
    } finally {
      setIsSending(false);
    }
  };

  const handleSend = async (text: string) => {
    await sendMessage(text, false);
  };

  const handleValidateAndSend = async (text: string) => {
    await sendMessage(text, true);
  };

  const handleNewConversation = () => {
    setConversationId(`conv-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
    setConversationStartedAt(new Date().toISOString());
    setMessages([]);
    setConversationStatus('open');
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
      <div className="flex-1 overflow-y-auto space-y-4">
        {messages.map((msg, idx) => (
          <MessageBubble key={idx} sender={msg.sender} text={msg.text} />
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-400">
        Status: <span className={conversationStatus === 'completed' ? 'text-emerald-400 font-medium' : 'text-blue-400 font-medium'}>{conversationStatus}</span>
      </p>
      {error && <p className="mt-3 text-sm text-red-300">{error}</p>}
      <ChatInput
        onSubmit={handleSend}
        onValidateSubmit={handleValidateAndSend}
        disabled={isSending}
        completed={conversationStatus === 'completed'}
      />
    </div>
  );
};

export default ChatInterface;