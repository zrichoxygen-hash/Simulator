import type { NextApiRequest, NextApiResponse } from 'next';
import fs from 'fs';
import path from 'path';

type ChatMessage = {
  sender: 'mentor' | 'user';
  text: string;
};

type ChatRequestBody = {
  message?: string;
  history?: ChatMessage[];
  conversationId?: string;
  userId?: string;
  conversationStartedAt?: string;
  criteria?: Array<{ name?: unknown; coefficient?: unknown; score?: unknown }>;
  scriptReference?: string;
  markCompleted?: boolean;
};

type ChatResponseBody = {
  reply: string;
  criterionScores: number[];
};

type MentorEvaluation = {
  reply: string;
  criterionScores: number[];
  stageName: string;
  stageStatus: 'open' | 'completed' | 'flagged';
};

const STAGES = ['Discovery', 'Ideation', 'Validation', 'Prototype', 'Pitch'];
let cachedApiEnv: Record<string, string> | null = null;

function loadApiEnvFile(): Record<string, string> {
  if (cachedApiEnv) {
    return cachedApiEnv;
  }

  const filePath = path.join(process.cwd(), 'API.env');
  const env: Record<string, string> = {};

  if (!fs.existsSync(filePath)) {
    cachedApiEnv = env;
    return env;
  }

  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) {
      continue;
    }

    const [key, ...rest] = line.split('=');
    const value = rest.join('=').trim();
    if (key.trim()) {
      env[key.trim()] = value.replace(/^"|"$/g, '');
    }
  }

  cachedApiEnv = env;
  return env;
}

function readEnv(...keys: string[]): string {
  const fileEnv = loadApiEnvFile();

  for (const key of keys) {
    const value = process.env[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }

    const fileValue = fileEnv[key];
    if (typeof fileValue === 'string' && fileValue.trim()) {
      return fileValue.trim();
    }
  }

  return '';
}

type PersistContext = {
  userId: string;
  conversationStartedAt: string;
  criteria: Array<{ name: string; coefficient: number }>;
  scriptReference: string;
  stageName: string;
  stageStatus: 'open' | 'completed' | 'flagged';
  criterionScoresFromModel?: number[];
};

function safeNumber(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.min(100, Math.round(value)));
}

function scoreCriteria(criteria: Array<{ name: string; coefficient: number }>, transcript: ChatMessage[]): number[] {
  const textBlob = transcript.map(msg => msg.text.toLowerCase()).join(' ');
  const userMessageCount = transcript.filter(msg => msg.sender === 'user').length;
  const base = Math.min(75, 40 + userMessageCount * 6);

  return criteria.slice(0, 5).map(item => {
    const name = item.name;
    const n = name.toLowerCase();
    let bonus = 0;

    if (n.includes('scamper') && (textBlob.includes('scamper') || textBlob.includes('substitute'))) {
      bonus += 15;
    }

    if (n.includes('prototype') && (textBlob.includes('prototype') || textBlob.includes('test'))) {
      bonus += 10;
    }

    if (n.includes('pitch') && (textBlob.includes('value proposition') || textBlob.includes('market'))) {
      bonus += 10;
    }

    if (n.includes('method') && (textBlob.includes('method') || textBlob.includes('approach'))) {
      bonus += 8;
    }

    return safeNumber(base + bonus);
  });
}

function deriveStageByTranscript(transcript: ChatMessage[]): string {
  const userTurns = transcript.filter(msg => msg.sender === 'user').length;
  const stageIndex = Math.min(STAGES.length - 1, Math.floor(userTurns / 2));
  return STAGES[stageIndex];
}

function normalizeStageStatus(status: string | undefined): 'open' | 'completed' | 'flagged' {
  if (status === 'completed' || status === 'flagged') {
    return status;
  }

  return 'open';
}

function normalizeStudentStatus(markCompleted: boolean): 'open' | 'completed' {
  return markCompleted ? 'completed' : 'open';
}

async function generateMentorEvaluationWithOpenAI(
  message: string,
  history: ChatMessage[],
  scriptReference: string,
  criteria: Array<{ name: string; coefficient: number }>
): Promise<MentorEvaluation | null> {
  const apiKey = readEnv('OPENAI_API_KEY');
  const model = readEnv('OPENAI_MODEL') || 'gpt-4o-mini';

  if (!apiKey) {
    return null;
  }

  const currentStage = deriveStageByTranscript(history);
  const hasMentorMessage = history.some(msg => msg.sender === 'mentor');
  const criteriaText = criteria.slice(0, 5).map((c, idx) => `${idx + 1}. ${c.name} (coefficient ${c.coefficient}/100)`).join('\n');

  const systemPrompt = [
    'You are the mentor AI for an innovation simulator.',
    'You must strictly follow the provided script and keep the learner in the current stage unless criteria are met.',
    'Default conversation rules (apply unless the provided script explicitly contradicts them):',
    '1) On the first mentor turn, briefly introduce that this is a simulation and ask the participant to explain their project.',
    '2) After that, stay in role-play mode inside the scenario.',
    '3) Do not provide explicit feedback, grading comments, or evaluation justifications in the conversation text.',
    '4) Ask one clear follow-up question each turn to keep the simulation moving.',
    'If the script contradicts any default rule above, the script takes priority for that point.',
    `First mentor turn: ${hasMentorMessage ? 'no' : 'yes'}`,
    `Current stage: ${currentStage}`,
    `Script:\n${scriptReference}`,
    `Evaluation criteria:\n${criteriaText || 'No criteria provided.'}`,
    'Return JSON only with keys: mentor_reply (string), stage_name (string), stage_status (open|completed|flagged), criterion_scores (array of numbers 0..100 length up to 5).'
  ].join('\n\n');

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.map(msg => ({ role: msg.sender === 'mentor' ? 'assistant' : 'user', content: msg.text })),
    { role: 'user', content: `Latest user message: ${message}` }
  ];

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        response_format: { type: 'json_object' },
        messages
      })
    });

    if (!response.ok) {
      console.warn('OpenAI call failed with status', response.status);
      return null;
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      return null;
    }

    const parsed = JSON.parse(content) as {
      mentor_reply?: unknown;
      stage_name?: unknown;
      stage_status?: unknown;
      criterion_scores?: unknown;
    };

    const criterionScores = Array.isArray(parsed.criterion_scores)
      ? parsed.criterion_scores
          .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
          .slice(0, 5)
          .map(safeNumber)
      : [];

    return {
      reply: typeof parsed.mentor_reply === 'string' && parsed.mentor_reply.trim()
        ? parsed.mentor_reply.trim()
        : buildMentorReply(message, history),
      stageName: typeof parsed.stage_name === 'string' && parsed.stage_name.trim()
        ? parsed.stage_name.trim()
        : currentStage,
      stageStatus: normalizeStageStatus(typeof parsed.stage_status === 'string' ? parsed.stage_status : undefined),
      criterionScores
    };
  } catch (error) {
    console.warn('OpenAI evaluation error', error);
    return null;
  }
}

function buildPayload(
  conversationId: string,
  transcript: ChatMessage[],
  userMessage: string,
  mentorReply: string,
  context: PersistContext
) {
  const nowIso = new Date().toISOString();
  const startedAt = new Date(context.conversationStartedAt);
  const durationSeconds = Number.isNaN(startedAt.getTime())
    ? 0
    : Math.max(0, Math.floor((Date.now() - startedAt.getTime()) / 1000));
  const criteria = context.criteria.slice(0, 5);
  const criteriaScores =
    Array.isArray(context.criterionScoresFromModel) && context.criterionScoresFromModel.length > 0
      ? context.criterionScoresFromModel.slice(0, 5).map(safeNumber)
      : scoreCriteria(criteria, transcript);
  const criteriaCoefficients = criteria.map(item => safeNumber(item.coefficient));
  const weightedTotal = criteriaScores.reduce((acc, score, i) => acc + score * (criteriaCoefficients[i] ?? 0), 0);
  const coeffTotal = criteriaCoefficients.reduce((acc, coeff) => acc + coeff, 0);
  const overallWeightedScore = coeffTotal > 0 ? safeNumber(weightedTotal / coeffTotal) : null;
  const conversationStatus = transcript.length >= 12 ? 'completed' : 'open';

  return {
    conversation_id: conversationId,
    user_id: context.userId,
    script_reference: context.scriptReference,
    conversation_started_at: context.conversationStartedAt,
    current_stage: context.stageName,
    conversation_duration_seconds: durationSeconds,
    transcript,
    message_count: transcript.length,
    criteria_labels: criteria.map(item => item.name),
    criteria_scores: criteriaScores,
    criteria_coefficients: criteriaCoefficients,
    overall_weighted_score: overallWeightedScore,
    conversation_status: context.stageStatus || conversationStatus,
    criterion_1_coefficient: criteriaCoefficients[0] ?? null,
    criterion_2_coefficient: criteriaCoefficients[1] ?? null,
    criterion_3_coefficient: criteriaCoefficients[2] ?? null,
    criterion_4_coefficient: criteriaCoefficients[3] ?? null,
    criterion_5_coefficient: criteriaCoefficients[4] ?? null,
    criterion_1_score: criteriaScores[0] ?? null,
    criterion_2_score: criteriaScores[1] ?? null,
    criterion_3_score: criteriaScores[2] ?? null,
    criterion_4_score: criteriaScores[3] ?? null,
    criterion_5_score: criteriaScores[4] ?? null,
    last_user_message: userMessage,
    last_mentor_reply: mentorReply,
    updated_at: nowIso
  };
}

async function persistConversation(
  conversationId: string,
  transcript: ChatMessage[],
  userMessage: string,
  mentorReply: string,
  context: PersistContext
): Promise<void> {
  const supabaseUrl = readEnv('SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'EXT_PUBLIC_SUPABASE_URL');
  const supabaseKey = readEnv(
    'SUPABASE_SERVICE_ROLE_KEY',
    'SUPABASE_SECRET_KEY',
    'SUPABASE_ANON_KEY',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY'
  );
  const tableName = readEnv('SUPABASE_CHAT_TABLE') || 'simulation_chat_logs';

  if (!supabaseUrl || !supabaseKey) {
    return;
  }

  const endpoint = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/${tableName}?on_conflict=conversation_id`;

  const payload = buildPayload(conversationId, transcript, userMessage, mentorReply, context);

  try {
    let response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify([payload])
    });

    if (!response.ok) {
      // Backward-compatible fallback for old schemas without KPI columns.
      const fallbackPayload = {
        conversation_id: conversationId,
        transcript,
        message_count: transcript.length,
        last_user_message: userMessage,
        last_mentor_reply: mentorReply,
        updated_at: new Date().toISOString()
      };

      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Prefer: 'resolution=merge-duplicates,return=minimal'
        },
        body: JSON.stringify([fallbackPayload])
      });
    }

    if (!response.ok) {
      // Non-blocking persistence: chat should keep working even if logging fails.
      console.warn('Supabase conversation upsert failed with status', response.status);
    }
  } catch (error) {
    console.warn('Supabase conversation upsert error', error);
  }
}

function buildMentorReply(message: string, history: ChatMessage[]): string {
  const normalized = message.toLowerCase();
  const hasMentorMessage = history.some(msg => msg.sender === 'mentor');

  if (!hasMentorMessage) {
    return 'Bienvenue dans cette simulation. Je joue le role de mentor dans un exercice d\'innovation. Pour commencer, peux-tu presenter ton projet en 4 points: probleme cible, public vise, solution proposee, et valeur differenciante?';
  }

  if (normalized.includes('prix') || normalized.includes('cost') || normalized.includes('cout')) {
    return 'D\'accord. Restons en simulation: quel est ton modele economique concret (prix, marge estimee, et canal de distribution principal) pour les 6 premiers mois ?';
  }

  if (normalized.includes('prototype') || normalized.includes('test')) {
    return 'Bien. Dans le cadre de la simulation, decris ton prochain test terrain: hypothese, methode de test, et indicateur de succes attendu.';
  }

  if (normalized.includes('client') || normalized.includes('user') || normalized.includes('march')) {
    return 'Dans ce scenario, precise ton segment prioritaire: qui est l\'utilisateur principal, quel besoin urgent il a, et pourquoi il choisirait ta solution plutot qu\'une alternative ?';
  }

  return 'Poursuivons la simulation. Quelle est la prochaine decision strategique que tu prends maintenant, et quel risque principal tu acceptes avec cette decision ?';
}

function scriptOverridesIntroRule(scriptReference: string): boolean {
  const s = scriptReference.toLowerCase();
  return (
    s.includes('skip introduction') ||
    s.includes('no introduction') ||
    s.includes('without introduction') ||
    s.includes('sans introduction') ||
    s.includes('pas d\'introduction') ||
    s.includes('commence directement')
  );
}

function enforceConversationReplyRules(reply: string, history: ChatMessage[], scriptReference: string): string {
  const hasMentorMessage = history.some(msg => msg.sender === 'mentor');
  const needsIntro = !hasMentorMessage && !scriptOverridesIntroRule(scriptReference);

  if (!needsIntro) {
    return reply;
  }

  const normalized = reply.toLowerCase();
  const alreadyHasIntro =
    normalized.includes('simulation') &&
    (normalized.includes('expliquer') || normalized.includes('présenter') || normalized.includes('presenter'));

  if (alreadyHasIntro) {
    return reply;
  }

  return `Bienvenue dans cette simulation. Mon role est de conduire l'exercice comme mentor. Pour commencer, peux-tu expliquer ton projet (probleme cible, public vise, solution, et valeur) ?\n\n${reply}`;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ChatResponseBody | { error: string }>
) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const body = (req.body ?? {}) as ChatRequestBody;
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const history = Array.isArray(body.history) ? body.history : [];
  const conversationId =
    typeof body.conversationId === 'string' && body.conversationId.trim()
      ? body.conversationId.trim()
      : '';
  const userId = typeof body.userId === 'string' && body.userId.trim() ? body.userId.trim() : 'anonymous';
  const conversationStartedAt =
    typeof body.conversationStartedAt === 'string' && body.conversationStartedAt.trim()
      ? body.conversationStartedAt.trim()
      : new Date().toISOString();
  const criteria = Array.isArray(body.criteria)
    ? body.criteria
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
  const scriptReference =
    typeof body.scriptReference === 'string' && body.scriptReference.trim()
      ? body.scriptReference.trim()
      : 'No script reference provided';
  const markCompleted = body.markCompleted === true;

  if (!message) {
    return res.status(400).json({ error: 'Message is required' });
  }

  const openAIEvaluation = await generateMentorEvaluationWithOpenAI(message, history, scriptReference, criteria);
  const rawReply = openAIEvaluation?.reply ?? buildMentorReply(message, history);
  const reply = enforceConversationReplyRules(rawReply, history, scriptReference);
  const transcript: ChatMessage[] = [...history, { sender: 'mentor', text: reply }];
  const responseCriterionScores =
    Array.isArray(openAIEvaluation?.criterionScores) && openAIEvaluation.criterionScores.length > 0
      ? openAIEvaluation.criterionScores.slice(0, 5).map(safeNumber)
      : scoreCriteria(criteria, transcript);
  const stageName = openAIEvaluation?.stageName ?? deriveStageByTranscript(transcript);
  const stageStatus = normalizeStudentStatus(markCompleted);

  if (conversationId) {
    await persistConversation(conversationId, transcript, message, reply, {
      userId,
      conversationStartedAt,
      criteria,
      scriptReference,
      stageName,
      stageStatus,
      criterionScoresFromModel: responseCriterionScores
    });
  }

  return res.status(200).json({ reply, criterionScores: responseCriterionScores });
}
