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
  stages?: Array<{ name?: unknown }>;
  scriptReference?: string;
  markCompleted?: boolean;
  previousCriterionScores?: number[];
};

type ChatResponseBody = {
  reply: string;
  criterionScores: number[];
  criterionExplanations: string[];
  stageName: string;
  starLevel: 1 | 2 | 3;
  evaluationTriggered: boolean;
  stageScore20: number;
};

type MentorEvaluation = {
  reply: string;
  criterionScores: number[];
  criterionExplanations: string[];
  stageName: string;
  stageStatus: 'open' | 'completed' | 'flagged';
};

const DEFAULT_STAGES = ['Introduction du projet', 'Exploration du besoin', 'Validation de la solution'];
const INTRO_USER_TURNS = 1;
const STAR_TURNS: Array<{ star: 1 | 2 | 3; requiredTurns: number }> = [
  { star: 1, requiredTurns: 2 },
  { star: 2, requiredTurns: 3 },
  { star: 3, requiredTurns: 4 }
];
let cachedApiEnv: Record<string, string> | null = null;

type ProgressState = {
  stageIndex: number;
  stageName: string;
  starLevel: 1 | 2 | 3;
  isIntroduction: boolean;
  cycleKey: string;
};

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

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function score20To100(score20: number): number {
  return safeNumber(Math.round((score20 / 20) * 100));
}

function score100To20(score100: number): number {
  return clamp((safeNumber(score100) / 100) * 20, 0, 20);
}

function isIntroductionStage(stageName: string): boolean {
  return stageName.trim().toLowerCase().includes('introduction');
}

function findStageIndex(stageName: string, stages: string[]): number {
  const normalized = stageName.trim().toLowerCase();
  const idx = stages.findIndex(s => s.trim().toLowerCase() === normalized);
  return idx >= 0 ? idx : 0;
}

function isCriterionRelevant(criterionName: string, fullText: string, lastUserMessage: string): boolean {
  const criterionTokens = criterionName
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .map(token => token.trim())
    .filter(token => token.length >= 4);

  if (criterionTokens.length === 0) {
    return false;
  }

  const recentHits = criterionTokens.filter(token => lastUserMessage.includes(token)).length;
  const globalHits = criterionTokens.filter(token => fullText.includes(token)).length;
  return recentHits > 0 || globalHits >= 2;
}

function scoreCriteria(criteria: Array<{ name: string; coefficient: number }>, transcript: ChatMessage[]): number[] {
  const textBlob = transcript.map(msg => msg.text.toLowerCase()).join(' ');
  const userMessageCount = transcript.filter(msg => msg.sender === 'user').length;
  const base = Math.min(75, 40 + userMessageCount * 6);

  return criteria.map(item => {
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

function scoreCriteriaStrict(
  criteria: Array<{ name: string; coefficient: number }>,
  transcript: ChatMessage[],
  previousScores: number[],
  modelScores: number[],
  modelExplanations: string[],
  stageName: string,
  stages: string[],
  stageStarLevel: 1 | 2 | 3
): { scores: number[]; explanations: string[] } {
  const fullText = transcript.map(msg => msg.text.toLowerCase()).join(' ');
  const lastUserMessage = [...transcript].reverse().find(msg => msg.sender === 'user')?.text.toLowerCase() ?? '';
  const userTurns = transcript.filter(msg => msg.sender === 'user').length;
  const stageIndex = findStageIndex(stageName, stages);
  const introStage = isIntroductionStage(stageName);
  const stageDifficulty = introStage ? 1 : stageStarLevel;

  // New grading policy: relevant criteria receive grades in [7,18] /20 with stricter caps at higher stars.
  const starCap20 = stageDifficulty === 1 ? 18 : stageDifficulty === 2 ? 16 : 14;
  const starFloor20 = 7;
  const stageCapPenalty = Math.min(2, stageIndex * 0.35);
  const hardCap20 = clamp(starCap20 - stageCapPenalty, 12, 18);
  const hardCap100 = score20To100(hardCap20);

  const vagueSignals = ['idk', 'je sais pas', 'not sure', 'maybe', 'peut-etre', 'aucune idee'];
  const structureSignals = [
    'because', 'parce', 'donc', 'therefore', 'risque', 'risk', 'test', 'prototype', 'client', 'market', 'marche',
    'kpi', 'metric', 'preuve', 'evidence', 'hypothese', 'hypothesis', 'timeline', 'roadmap', 'budget', 'cost', 'prix'
  ];

  const scores: number[] = [];
  const explanations: string[] = [];
  const previousNormalized = previousScores.map(s => safeNumber(s));

  for (let i = 0; i < criteria.length; i += 1) {
    const criterionName = criteria[i].name.toLowerCase();
    const criterionTokens = criterionName
      .split(/[^a-z0-9]+/i)
      .map(token => token.trim())
      .filter(token => token.length >= 4);

    const keywordHits = criterionTokens.filter(token => fullText.includes(token)).length;
    const structureHits = structureSignals.filter(token => lastUserMessage.includes(token)).length;
    const hasNumericSupport = /\d/.test(lastUserMessage);
    const wordCount = lastUserMessage.split(/\s+/).filter(Boolean).length;
    const vaguePenalty = vagueSignals.some(token => lastUserMessage.includes(token)) ? 15 : 0;
    const lengthBonus = wordCount >= 80 ? 12 : wordCount >= 40 ? 8 : wordCount >= 20 ? 4 : 0;

    const relevance = isCriterionRelevant(criteria[i].name, fullText, lastUserMessage);
    const previousScore = Number.isFinite(previousScores[i]) ? safeNumber(previousScores[i]) : null;
    const previous20 = previousScore === null ? 7 : score100To20(previousScore);
    const evidenceRaw = clamp(
      keywordHits * 2.6 + Math.min(8, structureHits * 1.6) + (hasNumericSupport ? 1.2 : 0) + (wordCount >= 80 ? 2.0 : wordCount >= 40 ? 1.2 : wordCount >= 20 ? 0.6 : 0) - vaguePenalty / 10,
      0,
      12
    );
    const strictnessPenalty20 = stageDifficulty === 1 ? 0 : stageDifficulty === 2 ? 1.0 : 2.0;
    const stagePenalty20 = Math.min(1.8, stageIndex * 0.3);
    const heuristic20 = clamp(7 + evidenceRaw - strictnessPenalty20 - stagePenalty20, starFloor20, hardCap20);

    const modelScore20 = Number.isFinite(modelScores[i]) ? score100To20(Number(modelScores[i])) : null;
    const blended20 = modelScore20 === null
      ? heuristic20
      : clamp(heuristic20 * 0.75 + modelScore20 * 0.25, starFloor20, hardCap20);

    const strongEvidence = keywordHits >= 2 && structureHits >= 2 && hasNumericSupport;
    const maxUp20 = stageDifficulty === 1
      ? (strongEvidence ? 2.4 : 1.6)
      : stageDifficulty === 2
        ? (strongEvidence ? 1.5 : 1.0)
        : (strongEvidence ? 1.0 : 0.6);
    const maxDown20 = stageDifficulty === 1 ? 1.4 : stageDifficulty === 2 ? 2.0 : 2.6;
    const strictCandidate20 = clamp(blended20, previous20 - maxDown20, previous20 + maxUp20);

    // Only criteria relevant to the current discussion can strongly gain points.
    let strictScore20 = strictCandidate20;
    if (!relevance) {
      if (previousScore !== null) {
        // Keep non-relevant criteria nearly stable, but allow micro-variation on transition evaluations.
        strictScore20 = clamp(strictCandidate20, previous20 - 0.4, previous20 + 0.4);
      } else {
        strictScore20 = 7;
      }
    }

    // Global ceiling on score according to selected star difficulty.
    strictScore20 = Math.min(strictScore20, hardCap20);
    const strictScore = score20To100(strictScore20);

    const delta = previousScore === null ? null : strictScore - previousScore;
    const variationText =
      delta === null
        ? `Premiere note calculee sur ce critere: ${strictScore20.toFixed(1)}/20.`
        : delta > 0
          ? `La note augmente de ${Math.round((delta / 100) * 20)} point(s) sur 20.`
          : delta < 0
            ? `La note baisse de ${Math.abs(Math.round((delta / 100) * 20))} point(s) sur 20.`
            : 'La note reste stable sur ce tour.';

    const relevanceText = relevance
      ? 'Critere juge pertinent dans l\'echange actuel.'
      : 'Critere non pertinent dans l\'echange actuel: aucun gain de points applique.';
    const evidenceText = `Justification: ${keywordHits} indice(s) lie(s) au critere detecte(s), ${structureHits} element(s) de structuration, ${hasNumericSupport ? 'avec' : 'sans'} element chiffre. ${relevanceText}`;
    const modelText = typeof modelExplanations[i] === 'string' && modelExplanations[i].trim()
      ? ` Observation IA: ${modelExplanations[i].trim().slice(0, 180)}`
      : '';

    scores.push(strictScore);
    explanations.push(`${variationText} ${evidenceText} Plafond actif: ${hardCap20.toFixed(1)}/20 (${stageDifficulty} etoile).${modelText}`);
  }

  // Fallback: on an evaluation transition, ensure at least one visible score movement.
  const hadPrevious = previousNormalized.length === scores.length && scores.length > 0;
  const allUnchanged = hadPrevious && scores.every((score, index) => score === previousNormalized[index]);
  if (allUnchanged) {
    const candidateIndexes = criteria
      .map((criterion, index) => ({ index, weight: Number.isFinite(criterion.coefficient) ? criterion.coefficient : 0 }))
      .sort((a, b) => b.weight - a.weight)
      .map(item => item.index);

    const targetIndex = candidateIndexes[0] ?? 0;
    const bumped = Math.min(hardCap100, scores[targetIndex] + score20To100(0.2));
    if (bumped !== scores[targetIndex]) {
      scores[targetIndex] = bumped;
      explanations[targetIndex] = `${explanations[targetIndex]} Ajustement de transition applique pour rendre la progression visible (+0.2/20).`;
    }
  }

  return { scores, explanations };
}

function deriveProgressByTranscript(transcript: ChatMessage[], stages: string[]): ProgressState {
  const userTurns = transcript.filter(msg => msg.sender === 'user').length;
  const sourceStages = stages.length > 0 ? stages : DEFAULT_STAGES;
  if (sourceStages.length === 0) {
    return {
      stageIndex: 0,
      stageName: DEFAULT_STAGES[0],
      starLevel: 1,
      isIntroduction: true,
      cycleKey: '0-1'
    };
  }

  const hasIntroAsFirst = isIntroductionStage(sourceStages[0]);
  if (hasIntroAsFirst && userTurns <= INTRO_USER_TURNS) {
    return {
      stageIndex: 0,
      stageName: sourceStages[0],
      starLevel: 1,
      isIntroduction: true,
      cycleKey: '0-1'
    };
  }

  let stageIndex = hasIntroAsFirst ? 1 : 0;
  let remainingTurns = hasIntroAsFirst ? Math.max(0, userTurns - INTRO_USER_TURNS) : userTurns;

  if (stageIndex >= sourceStages.length) {
    const lastIndex = sourceStages.length - 1;
    return {
      stageIndex: lastIndex,
      stageName: sourceStages[lastIndex],
      starLevel: 3,
      isIntroduction: isIntroductionStage(sourceStages[lastIndex]),
      cycleKey: `${lastIndex}-3`
    };
  }

  for (let i = stageIndex; i < sourceStages.length; i += 1) {
    const stageName = sourceStages[i];

    if (isIntroductionStage(stageName)) {
      return {
        stageIndex: i,
        stageName,
        starLevel: 1,
        isIntroduction: true,
        cycleKey: `${i}-1`
      };
    }

    for (const starBand of STAR_TURNS) {
      if (remainingTurns < starBand.requiredTurns) {
        return {
          stageIndex: i,
          stageName,
          starLevel: starBand.star,
          isIntroduction: false,
          cycleKey: `${i}-${starBand.star}`
        };
      }

      remainingTurns -= starBand.requiredTurns;
    }
  }

  const lastIndex = sourceStages.length - 1;
  return {
    stageIndex: lastIndex,
    stageName: sourceStages[lastIndex],
    starLevel: 3,
    isIntroduction: isIntroductionStage(sourceStages[lastIndex]),
    cycleKey: `${lastIndex}-3`
  };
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
  criteria: Array<{ name: string; coefficient: number }>,
  stages: string[],
  progress: ProgressState
): Promise<MentorEvaluation | null> {
  const apiKey = readEnv('OPENAI_API_KEY');
  const model = readEnv('OPENAI_MODEL') || 'gpt-4o-mini';

  if (!apiKey) {
    return null;
  }

  const stageList = stages.length > 0 ? stages : DEFAULT_STAGES;
  const currentStage = progress.stageName;
  const introStage = progress.isIntroduction;
  const stageDifficulty = introStage ? 1 : progress.starLevel;
  const hasMentorMessage = history.some(msg => msg.sender === 'mentor');
  const previousMentorQuestions = getMentorQuestionHistory(history);
  const criteriaText = criteria.map((c, idx) => `${idx + 1}. ${c.name} (coefficient ${c.coefficient}/100)`).join('\n');
  const stagesText = stageList.map((stage, idx) => `${idx + 1}. ${stage}`).join('\n');

  const systemPrompt = [
    'You are the mentor AI for an innovation simulator.',
    'You must strictly follow the provided script and keep the learner in the current stage unless criteria are met.',
    'The interview is structured in ordered stages defined by the admin. You must use these stages to conduct the interview.',
    introStage
      ? 'Current stage is introduction: ask simple onboarding questions only.'
      : `Current stage difficulty is ${stageDifficulty} star(s): ${stageDifficulty === 1 ? 'amateur/simple and low challenge' : stageDifficulty === 2 ? 'challenging with 2 to 5 deeper follow-up questions in this stage' : 'very hard with 2 to 7 strong challenge questions in this stage, pushing limits.'}`,
    'For non-introduction stages, the challenge must increase with each stage and with each difficulty star.',
    'Default conversation rules (apply unless the provided script explicitly contradicts them):',
    '1) On the first mentor turn, briefly introduce that this is a simulation and ask the participant to explain their project.',
    '2) After that, stay in role-play mode inside the scenario.',
    '3) Do not provide explicit feedback, grading comments, or evaluation justifications in the conversation text.',
    '4) Ask exactly one clear follow-up question each turn to keep the simulation moving.',
    '5) Never ask multiple questions in one turn.',
    '6) Use concise bullet points before the question when useful (max two bullets).',
    '7) Avoid semantic repetition: each new question must explore a new expert angle (evidence, trade-off, risk, metrics, falsification, execution constraints).',
    'If the script contradicts any default rule above, the script takes priority for that point.',
    `First mentor turn: ${hasMentorMessage ? 'no' : 'yes'}`,
    `Current stage: ${currentStage}`,
    `Current star difficulty in this stage: ${stageDifficulty}/3`,
    `Ordered interview stages:\n${stagesText}`,
    `Script:\n${scriptReference}`,
    `Recent mentor questions to avoid repeating:\n${previousMentorQuestions.join('\n') || 'None'}`,
    `Evaluation criteria:\n${criteriaText || 'No criteria provided.'}`,
    'Scoring must be strict and evidence-based. Do not inflate scores.',
    'Only award points to criteria that are relevant to the current discussion turn.',
    'Scoring targets by difficulty: 1 star about 8/20 max, 2 stars about 12/20 max, 3 stars up to 17/20 max.',
    'Do not ever produce an effective final score above 17/20.',
    `Return JSON only with keys: mentor_reply (string), stage_name (string), stage_status (open|completed|flagged), criterion_scores (array of numbers 0..100 with exactly ${criteria.length} values), criterion_explanations (array of short strings with exactly ${criteria.length} values).`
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
      criterion_explanations?: unknown;
    };

    const criterionScores = Array.isArray(parsed.criterion_scores)
      ? parsed.criterion_scores
          .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
          .slice(0, criteria.length)
          .map(safeNumber)
      : [];

    const criterionExplanations = Array.isArray(parsed.criterion_explanations)
      ? parsed.criterion_explanations
          .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
          .slice(0, criteria.length)
      : [];

    return {
      reply: typeof parsed.mentor_reply === 'string' && parsed.mentor_reply.trim()
        ? parsed.mentor_reply.trim()
        : buildMentorReply(message, history),
      stageName: typeof parsed.stage_name === 'string' && parsed.stage_name.trim()
        ? parsed.stage_name.trim()
        : currentStage,
      stageStatus: normalizeStageStatus(typeof parsed.stage_status === 'string' ? parsed.stage_status : undefined),
      criterionScores,
      criterionExplanations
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
  const firstFiveCriteria = context.criteria.slice(0, 5);
  const criteriaScores =
    Array.isArray(context.criterionScoresFromModel) && context.criterionScoresFromModel.length > 0
      ? context.criterionScoresFromModel.map(safeNumber)
      : scoreCriteria(context.criteria, transcript);
  const criteriaCoefficients = context.criteria.map(item => safeNumber(item.coefficient));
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
    criteria_labels: context.criteria.map(item => item.name),
    criteria_scores: criteriaScores,
    criteria_coefficients: criteriaCoefficients,
    overall_weighted_score: overallWeightedScore,
    conversation_status: context.stageStatus || conversationStatus,
    criterion_1_coefficient: firstFiveCriteria[0] ? safeNumber(firstFiveCriteria[0].coefficient) : null,
    criterion_2_coefficient: firstFiveCriteria[1] ? safeNumber(firstFiveCriteria[1].coefficient) : null,
    criterion_3_coefficient: firstFiveCriteria[2] ? safeNumber(firstFiveCriteria[2].coefficient) : null,
    criterion_4_coefficient: firstFiveCriteria[3] ? safeNumber(firstFiveCriteria[3].coefficient) : null,
    criterion_5_coefficient: firstFiveCriteria[4] ? safeNumber(firstFiveCriteria[4].coefficient) : null,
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

function normalizeTextForCompare(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractQuestions(text: string): string[] {
  const matches = text.match(/[^?]*\?/g);
  if (!matches) {
    return [];
  }

  return matches.map(q => q.trim()).filter(Boolean);
}

function getMentorQuestionHistory(history: ChatMessage[]): string[] {
  return history
    .filter(msg => msg.sender === 'mentor')
    .flatMap(msg => extractQuestions(msg.text))
    .map(q => normalizeTextForCompare(q))
    .filter(Boolean)
    .slice(-10);
}

function tokenSet(value: string): Set<string> {
  return new Set(
    normalizeTextForCompare(value)
      .split(' ')
      .filter(token => token.length >= 4)
  );
}

function overlapRatio(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) {
    return 0;
  }

  let common = 0;
  for (const token of Array.from(a)) {
    if (b.has(token)) {
      common += 1;
    }
  }

  return common / Math.max(a.size, b.size);
}

function isRepeatedQuestion(candidateQuestion: string, previousQuestions: string[]): boolean {
  const normalizedCandidate = normalizeTextForCompare(candidateQuestion);
  if (!normalizedCandidate) {
    return false;
  }

  const candidateTokens = tokenSet(normalizedCandidate);
  return previousQuestions.some(prev => {
    if (prev === normalizedCandidate) {
      return true;
    }

    return overlapRatio(candidateTokens, tokenSet(prev)) >= 0.72;
  });
}

function pickExpertQuestion(
  stageName: string,
  starLevel: 1 | 2 | 3,
  criteria: Array<{ name: string; coefficient: number }>,
  previousQuestions: string[],
  lastUserMessage: string
): string {
  const focusCriteria = criteria
    .slice()
    .sort((a, b) => b.coefficient - a.coefficient)
    .slice(0, 3)
    .map(c => c.name);

  const stage = stageName.toLowerCase();
  const userHasNumbers = /\d/.test(lastUserMessage);

  const introPool = [
    'Quel probleme precis resolves-tu, pour quel segment client unique, et quel signal concret prouve que ce probleme est prioritaire ?'
  ];
  const star1Pool = [
    `Quelle hypothese centrale testes-tu dans cette etape, et quelle mesure objective vas-tu suivre pour valider ${focusCriteria[0] ?? 'ce critere'} ?`,
    'Quel est le risque numero 1 de ta proposition actuelle, et quelle action preventive immediate mets-tu en place ?'
  ];
  const star2Pool = [
    `Si ton hypothese principale est fausse, quel plan alternatif actives-tu sous 7 jours, avec quel cout et quel impact attendu sur ${focusCriteria[0] ?? 'la performance'} ?`,
    'Donne un scenario chiffre de test terrain: taille d echantillon, seuil de succes, et decision go/no-go associee.'
  ];
  const star3Pool = [
    'Defends ton choix face a un investisseur sceptique: quelle preuve falsifiable presentes-tu, quel contre-argument anticipes-tu, et a partir de quel seuil tu pivotes ?',
    'Fais une analyse de sensibilite: quels 2 parametres peuvent faire echouer ton modele, de combien, et quel mecanisme de mitigation maintient la viabilite ?'
  ];

  const stageSpecific = stage.includes('validation')
    ? ['Quel protocole d experimentation elimine le biais de confirmation dans ta validation, et quel resultat invaliderait explicitement ta solution ?']
    : stage.includes('exploration')
      ? ['Quelle preuve terrain differencie un besoin reel d une preference declaree, et comment la mesures-tu sans auto-selection ?']
      : [];

  const pool = isIntroductionStage(stageName)
    ? introPool
    : starLevel === 1
      ? [...stageSpecific, ...star1Pool]
      : starLevel === 2
        ? [...stageSpecific, ...star2Pool]
        : [...stageSpecific, ...star3Pool];

  const orderedPool = userHasNumbers
    ? pool
    : pool.slice().sort((a, b) => (a.includes('chiffre') ? -1 : 1) - (b.includes('chiffre') ? -1 : 1));

  for (const question of orderedPool) {
    if (!isRepeatedQuestion(question, previousQuestions)) {
      return question;
    }
  }

  return orderedPool[0] ?? 'Quelle preuve la plus dure a obtenir peux-tu fournir maintenant pour demontrer la robustesse de ta proposition ?';
}

function formatMentorReply(reply: string): string {
  const compact = reply.replace(/\s+/g, ' ').trim();
  if (!compact) {
    return reply;
  }

  const sentences = compact
    .split(/(?<=[.!?])\s+/)
    .map(s => s.trim())
    .filter(Boolean);

  const questionSentence = sentences.find(s => s.includes('?'));
  const contextPoints = sentences.filter(s => !s.includes('?')).slice(0, 2);

  if (contextPoints.length === 0 && questionSentence) {
    return `- Question: ${questionSentence}`;
  }

  const lines: string[] = [];
  for (const point of contextPoints) {
    lines.push(`- ${point}`);
  }

  if (questionSentence) {
    lines.push(`- Question: ${questionSentence}`);
  } else if (sentences.length > 0) {
    const fallback = sentences[sentences.length - 1].replace(/[.!]+$/, '');
    lines.push(`- Question: ${fallback} ?`);
  }

  return lines.join('\n');
}

function enforceExpertNonRepetitiveReply(
  reply: string,
  history: ChatMessage[],
  criteria: Array<{ name: string; coefficient: number }>,
  stageName: string,
  starLevel: 1 | 2 | 3,
  userMessage: string
): string {
  const previousQuestions = getMentorQuestionHistory(history);
  const currentQuestions = extractQuestions(reply);
  const currentMainQuestion = currentQuestions[currentQuestions.length - 1] ?? '';

  const superficialSignals = ['peux tu expliquer', 'quelle est la prochaine decision', 'poursuivons la simulation'];
  const normalizedCurrent = normalizeTextForCompare(currentMainQuestion);
  const seemsSuperficial = superficialSignals.some(signal => normalizedCurrent.includes(signal));
  const repeated = isRepeatedQuestion(currentMainQuestion, previousQuestions);

  if (!repeated && !seemsSuperficial && currentMainQuestion) {
    return reply;
  }

  const expertQuestion = pickExpertQuestion(stageName, starLevel, criteria, previousQuestions, userMessage);
  return `- Point de focus: reponds avec des faits, des arbitrages et des preuves.\n- Question: ${expertQuestion}`;
}

function enforceConversationReplyRules(reply: string, history: ChatMessage[], scriptReference: string): string {
  const hasMentorMessage = history.some(msg => msg.sender === 'mentor');
  const needsIntro = !hasMentorMessage && !scriptOverridesIntroRule(scriptReference);

  if (!needsIntro) {
    return formatMentorReply(reply);
  }

  const normalized = reply.toLowerCase();
  const alreadyHasIntro =
    normalized.includes('simulation') &&
    (normalized.includes('expliquer') || normalized.includes('présenter') || normalized.includes('presenter'));

  if (alreadyHasIntro) {
    return formatMentorReply(reply);
  }

  return formatMentorReply(`Bienvenue dans cette simulation. Mon role est de conduire l'exercice comme mentor. Pour commencer, peux-tu expliquer ton projet (probleme cible, public vise, solution, et valeur) ?\n\n${reply}`);
}

function computeStageScore20(
  criteria: Array<{ name: string; coefficient: number }>,
  criterionScores100: number[]
): number {
  if (criteria.length === 0 || criterionScores100.length === 0) {
    return 7;
  }

  let weighted = 0;
  let weightSum = 0;

  for (let i = 0; i < criteria.length; i += 1) {
    const coeff = Number.isFinite(criteria[i]?.coefficient) ? Number(criteria[i].coefficient) : 0;
    if (coeff <= 0) {
      continue;
    }

    const note20 = score100To20(criterionScores100[i] ?? 0);
    weighted += note20 * coeff;
    weightSum += coeff;
  }

  if (weightSum <= 0) {
    return 7;
  }

  return clamp(weighted / weightSum, 7, 18);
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
  const stages = Array.isArray(body.stages)
    ? body.stages
        .map(item => ({ name: typeof item?.name === 'string' ? item.name.trim() : '' }))
        .filter(item => item.name.length > 0)
        .map(item => item.name)
    : DEFAULT_STAGES;
  const scriptReference =
    typeof body.scriptReference === 'string' && body.scriptReference.trim()
      ? body.scriptReference.trim()
      : 'No script reference provided';
  const markCompleted = body.markCompleted === true;
  const previousCriterionScores = Array.isArray(body.previousCriterionScores)
    ? body.previousCriterionScores
        .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
        .slice(0, criteria.length)
        .map(safeNumber)
    : [];

  if (!message) {
    return res.status(400).json({ error: 'Message is required' });
  }

  const priorHistory =
    history.length > 0 &&
    history[history.length - 1].sender === 'user' &&
    history[history.length - 1].text.trim() === message
      ? history.slice(0, -1)
      : history;
  const previousProgress = deriveProgressByTranscript(priorHistory, stages);
  const currentProgress = deriveProgressByTranscript(history, stages);
  const evaluationTriggered = previousProgress.cycleKey !== currentProgress.cycleKey;

  const openAIEvaluation = await generateMentorEvaluationWithOpenAI(
    message,
    history,
    scriptReference,
    criteria,
    stages,
    currentProgress
  );
  const rawReply = openAIEvaluation?.reply ?? buildMentorReply(message, history);
  const baseReply = enforceConversationReplyRules(rawReply, history, scriptReference);
  const reply = enforceExpertNonRepetitiveReply(
    baseReply,
    history,
    criteria,
    currentProgress.stageName,
    currentProgress.starLevel,
    message
  );
  const transcript: ChatMessage[] = [...history, { sender: 'mentor', text: reply }];
  const strictAssessment = evaluationTriggered
    ? scoreCriteriaStrict(
        criteria,
        transcript,
        previousCriterionScores,
        openAIEvaluation?.criterionScores ?? scoreCriteria(criteria, transcript),
        openAIEvaluation?.criterionExplanations ?? [],
        currentProgress.stageName,
        stages,
        currentProgress.starLevel
      )
    : {
        scores: previousCriterionScores.length > 0 ? previousCriterionScores : criteria.map(() => score20To100(7)),
        explanations: criteria.map(
          () => 'Pas d\'evaluation sur ce message: la note est mise a jour uniquement au passage d\'etoile ou d\'etape.'
        )
      };
  const responseCriterionScores = strictAssessment.scores;
  const responseCriterionExplanations = strictAssessment.explanations;
  const stageName = currentProgress.stageName;
  const stageScore20 = Number(computeStageScore20(criteria, responseCriterionScores).toFixed(1));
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

  return res.status(200).json({
    reply,
    criterionScores: responseCriterionScores,
    criterionExplanations: responseCriterionExplanations,
    stageName,
    starLevel: currentProgress.starLevel,
    evaluationTriggered,
    stageScore20
  });
}
