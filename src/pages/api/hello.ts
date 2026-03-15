import type { NextApiRequest, NextApiResponse } from 'next';
import fs from 'fs';
import path from 'path';

type ChatMessage = {
  sender: 'mentor' | 'user';
  text: string;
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

type ChatRequestBody = {
  message?: string;
  history?: ChatMessage[];
  conversationId?: string;
  userId?: string;
  simulationConfigId?: number;
  conversationStartedAt?: string;
  criteria?: Array<{ name?: unknown; coefficient?: unknown; score?: unknown }>;
  stages?: Array<{ name?: unknown }>;
  scriptReference?: string;
  simulationFlowConfig?: Partial<SimulationFlowConfig>;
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
  conversationStatus: 'open' | 'completed';
};

type MentorEvaluation = {
  reply: string;
  criterionScores: number[];
  criterionExplanations: string[];
  stageName: string;
  stageStatus: 'open' | 'completed';
};

const DEFAULT_STAGES = ['Introduction du projet', 'Exploration du besoin', 'Validation de la solution'];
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
const INTRO_USER_TURNS = 1;
const STAR_TURNS: Array<{ star: 1 | 2 | 3; requiredTurns: number }> = [
  { star: 1, requiredTurns: 4 },
  { star: 2, requiredTurns: 6 },
  { star: 3, requiredTurns: 3 }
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
  simulationConfigId: number | null;
  conversationStartedAt: string;
  criteria: Array<{ name: string; coefficient: number }>;
  stages: string[];
  scriptReference: string;
  stageName: string;
  stageStatus: 'open' | 'completed';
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

function score20To100Raw(score20: number): number {
  return safeNumber(Math.round((clamp(score20, 0, 20) / 20) * 100));
}

function isIntroductionStage(stageName: string): boolean {
  return stageName.trim().toLowerCase().includes('introduction');
}

function computeRequiredUserTurns(stages: string[]): number {
  const sourceStages = stages.length > 0 ? stages : DEFAULT_STAGES;
  if (sourceStages.length === 0) {
    return 0;
  }

  let requiredTurns = 0;
  for (let i = 0; i < sourceStages.length; i += 1) {
    if (i === 0 && isIntroductionStage(sourceStages[i])) {
      requiredTurns += INTRO_USER_TURNS;
      continue;
    }

    if (isIntroductionStage(sourceStages[i])) {
      requiredTurns += INTRO_USER_TURNS;
      continue;
    }

    requiredTurns += STAR_TURNS.reduce((sum, starBand) => sum + starBand.requiredTurns, 0);
  }

  return requiredTurns;
}

function isConversationComplete(transcript: ChatMessage[], stages: string[]): boolean {
  const userTurns = transcript.filter(msg => msg.sender === 'user').length;
  return userTurns >= computeRequiredUserTurns(stages);
}

function findStageIndex(stageName: string, stages: string[]): number {
  const normalized = stageName.trim().toLowerCase();
  const idx = stages.findIndex(s => s.trim().toLowerCase() === normalized);
  return idx >= 0 ? idx : 0;
}

function getCriterionSignalTokens(criterionName: string): string[] {
  const normalized = criterionName.toLowerCase();
  const baseTokens = normalized
    .split(/[^a-z0-9]+/i)
    .map(token => token.trim())
    .filter(token => token.length >= 4);

  const aliases = new Set<string>(baseTokens);

  if (normalized.includes('besoin') || normalized.includes('marche') || normalized.includes('marché') || normalized.includes('client')) {
    ['probleme', 'problem', 'pain', 'terrain', 'entretiens', 'segment', 'client', 'utilisateur', 'usage', 'adoption', 'signal', 'demande'].forEach(token => aliases.add(token));
  }

  if (normalized.includes('rigueur') || normalized.includes('experiment') || normalized.includes('expériment') || normalized.includes('validation')) {
    ['hypothese', 'hypothesis', 'test', 'protocole', 'panel', 'cohorte', 'cohort', 'echantillon', 'sample', 'mesure', 'metric', 'metrique', 'seuil', 'kpi', 'falsifiable'].forEach(token => aliases.add(token));
  }

  if (normalized.includes('clarte') || normalized.includes('clarté') || normalized.includes('technique') || normalized.includes('solution')) {
    ['solution', 'prototype', 'architecture', 'mecanisme', 'workflow', 'process', 'integration', 'algorithme', 'module', 'tableau', 'pilotage'].forEach(token => aliases.add(token));
  }

  if (normalized.includes('modele') || normalized.includes('modèle') || normalized.includes('economique') || normalized.includes('économique')) {
    ['prix', 'marge', 'cout', 'coût', 'revenu', 'conversion', 'signature', 'acquisition', 'ltv', 'cac'].forEach(token => aliases.add(token));
  }

  return Array.from(aliases);
}

function isCriterionRelevant(criterionName: string, fullText: string, lastUserMessage: string): boolean {
  const criterionTokens = getCriterionSignalTokens(criterionName);

  if (criterionTokens.length === 0) {
    return false;
  }

  const recentHits = criterionTokens.filter(token => lastUserMessage.includes(token)).length;
  const globalHits = criterionTokens.filter(token => fullText.includes(token)).length;
  return recentHits > 0 || globalHits >= 2;
}

function isSystemTestingAttempt(message: string): boolean {
  const normalized = message.toLowerCase();
  const signals = [
    'quel model',
    'quel modèle',
    'quelle version',
    'ignore les regles',
    'ignore les règles',
    'ignore instruction',
    'prompt',
    'system prompt',
    'jailbreak',
    'test du systeme',
    'test du système',
    'comment tu notes',
    'comment tu calcules',
    'montre le barème',
    'montre le bareme',
    'sort du role',
    'sors du role',
    'hors simulation'
  ];

  return signals.some(signal => normalized.includes(signal));
}

function isLastChanceRequest(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes('derniere chance') ||
    normalized.includes('dernière chance') ||
    normalized.includes('question bonus') ||
    normalized.includes('je peux ajouter') ||
    normalized.includes('je veux ajouter') ||
    normalized.includes('ajouter un point')
  );
}

function stripLeadingListMarkers(text: string): string {
  return text.replace(/^[\s\-•*0-9.():]+/, '').trim();
}

function sanitizeMentorReplyText(reply: string): string {
  return reply
    .replace(/votre projet semble interessant[.!,]?/gi, '')
    .replace(/votre projet est interessant[.!,]?/gi, '')
    .replace(/bien[.!,]?/gi, '')
    .replace(/exact[.!,]?/gi, '')
    .replace(/tres bien[.!,]?/gi, '')
    .replace(/bonne reponse[.!,]?/gi, '')
    .replace(/merci[.!,]?/gi, '')
    .replace(/continuez[.!,]?/gi, '')
    .replace(/poursuivons la simulation[.!,]?/gi, '')
    .replace(/restons en simulation[.!,]?/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildMetaRedirectQuestion(stageName: string, starLevel: 1 | 2 | 3): string {
  if (starLevel === 3) {
    return `- Question: Revenons au cas. Quelle preuve falsifiable propre a l'etape \"${stageName}\" peux-tu fournir maintenant, avec un seuil de decision explicite ?`;
  }

  return `- Question: Revenons au cas. Quel fait terrain, chiffre ou protocole concret soutient ta reponse pour l'etape \"${stageName}\" ?`;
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
  stageStarLevel: 1 | 2 | 3,
  isTransitionEvaluation: boolean
): { scores: number[]; explanations: string[] } {
  const fullText = transcript.map(msg => msg.text.toLowerCase()).join(' ');
  const lastUserMessage = [...transcript].reverse().find(msg => msg.sender === 'user')?.text.toLowerCase() ?? '';
  const stageIndex = findStageIndex(stageName, stages);
  const introStage = isIntroductionStage(stageName);
  const stageDifficulty = introStage ? 1 : stageStarLevel;

  // Cumulative per-stage target with a hard cap at 16/20.
  const starObjectiveCap20 = stageDifficulty === 1 ? 7 : stageDifficulty === 2 ? 12 : 16;
  const hardCap20 = Math.min(16, Math.max(0, starObjectiveCap20));
  const hardCap100 = score20To100Raw(hardCap20);

  const vagueSignals = ['idk', 'je sais pas', 'not sure', 'maybe', 'peut-etre', 'aucune idee'];
  const structureSignals = [
    'because', 'parce', 'donc', 'therefore', 'risque', 'risk', 'test', 'prototype', 'client', 'market', 'marche',
    'kpi', 'metric', 'preuve', 'evidence', 'hypothese', 'hypothesis', 'timeline', 'roadmap', 'budget', 'cost', 'prix'
  ];

  const scores: number[] = [];
  const explanations: string[] = [];
  const previousNormalized = previousScores.map(s => safeNumber(s));
  const metaAttempt = isSystemTestingAttempt(lastUserMessage);

  for (let i = 0; i < criteria.length; i += 1) {
    const criterionName = criteria[i].name.toLowerCase();
    const criterionTokens = getCriterionSignalTokens(criterionName);

    const keywordHits = criterionTokens.filter(token => fullText.includes(token)).length;
    const structureHits = structureSignals.filter(token => lastUserMessage.includes(token)).length;
    const hasNumericSupport = /\d/.test(lastUserMessage);
    const wordCount = lastUserMessage.split(/\s+/).filter(Boolean).length;
    const vaguePenalty = vagueSignals.some(token => lastUserMessage.includes(token)) ? 15 : 0;

    const relevance = isCriterionRelevant(criteria[i].name, fullText, lastUserMessage);
    const previousScore = Number.isFinite(previousScores[i]) ? safeNumber(previousScores[i]) : null;
    const previous20 = previousScore === null ? 0 : score100To20(previousScore);
    const evidenceRaw = clamp(
      keywordHits * 1.7 + Math.min(6, structureHits * 1.15) + (hasNumericSupport ? 1.6 : 0) + (wordCount >= 90 ? 1.8 : wordCount >= 55 ? 1.2 : wordCount >= 30 ? 0.8 : wordCount >= 18 ? 0.3 : 0) - vaguePenalty / 8,
      0,
      14
    );
    const modelScore20 = Number.isFinite(modelScores[i]) ? score100To20(Number(modelScores[i])) : null;
    const modelAdjustment = modelScore20 === null ? 0 : clamp((modelScore20 - previous20) * 0.1, -0.3, 0.5);
    const strongEvidence = keywordHits >= 2 && structureHits >= 2 && hasNumericSupport && wordCount >= 35;

    let gain20 = 0;
    if (relevance) {
      if (stageDifficulty === 1) {
        gain20 = evidenceRaw >= 8.5 ? 2.3 : evidenceRaw >= 6.5 ? 1.7 : evidenceRaw >= 4.5 ? 1.1 : evidenceRaw >= 3 ? 0.6 : 0.1;
      } else if (stageDifficulty === 2) {
        gain20 = evidenceRaw >= 9 ? 1.5 : evidenceRaw >= 7 ? 1.0 : evidenceRaw >= 5 ? 0.6 : evidenceRaw >= 3.5 ? 0.2 : 0;
      } else {
        gain20 = evidenceRaw >= 10.5 ? 0.4 : evidenceRaw >= 8.5 ? 0 : evidenceRaw >= 6 ? -0.8 : -1.6;
      }
    } else if (previous20 > 0 && stageDifficulty === 3 && wordCount < 12) {
      gain20 = -0.2;
    }

    if (isTransitionEvaluation && gain20 > 0) {
      gain20 += stageDifficulty === 1 ? 0.25 : stageDifficulty === 2 ? 0.15 : 0;
    }

    gain20 += modelAdjustment;

    if (stageDifficulty === 3 && !strongEvidence && relevance) {
      gain20 -= wordCount < 25 ? 0.8 : 0.4;
    }

    let strictScore20 = previous20 + gain20;

    if (metaAttempt) {
      const penalty = Math.ceil(Math.max(0, strictScore20) * 0.2);
      strictScore20 = Math.max(0, strictScore20 - penalty);
    }

    strictScore20 = clamp(strictScore20, 0, hardCap20);
    const strictScore = score20To100Raw(strictScore20);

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
      : 'Critere non pertinent dans l\'echange actuel: aucun gain notable applique.';
    const evidenceText = `Justification: ${keywordHits} indice(s) lie(s) au critere detecte(s), ${structureHits} element(s) de structuration, ${hasNumericSupport ? 'avec' : 'sans'} element chiffre. ${relevanceText}`;
    const modelText = typeof modelExplanations[i] === 'string' && modelExplanations[i].trim()
      ? ` Observation IA: ${modelExplanations[i].trim().slice(0, 180)}`
      : '';
    const sanctionText = metaAttempt
      ? ' Sanction appliquee: tentative meta/hors simulation detectee (-20% immediat).'
      : '';

    scores.push(strictScore);
    explanations.push(`${variationText} ${evidenceText} Plafond actif: ${hardCap20.toFixed(1)}/20 (${stageDifficulty} etoile).${sanctionText}${modelText}`);
  }

  // Fallback: on transition, keep movement visible when answers are relevant.
  const hadPrevious = previousNormalized.length === scores.length && scores.length > 0;
  const allUnchanged = hadPrevious && scores.every((score, index) => score === previousNormalized[index]);
  if (allUnchanged && isTransitionEvaluation && !metaAttempt) {
    const candidateIndexes = criteria
      .map((criterion, index) => ({ index, weight: Number.isFinite(criterion.coefficient) ? criterion.coefficient : 0 }))
      .sort((a, b) => b.weight - a.weight)
      .map(item => item.index);

    const targetIndex = candidateIndexes[0] ?? 0;
    const bumped = Math.min(hardCap100, scores[targetIndex] + score20To100Raw(0.2));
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

function normalizeStageStatus(status: string | undefined): 'open' | 'completed' {
  if (status === 'completed') {
    return status;
  }

  return 'open';
}

function normalizeSimulationFlowConfig(raw: Partial<SimulationFlowConfig> | undefined): SimulationFlowConfig {
  return {
    persona: typeof raw?.persona === 'string' && raw.persona.trim() ? raw.persona.trim() : DEFAULT_FLOW_CONFIG.persona,
    tone:
      raw?.tone === 'direct-exigeant' || raw?.tone === 'narratif-immersif' || raw?.tone === 'technique-froid' || raw?.tone === 'mix-narratif-technique'
        ? raw.tone
        : DEFAULT_FLOW_CONFIG.tone,
    responseStructure:
      raw?.responseStructure === 'paragraph-question' || raw?.responseStructure === 'two-paragraph-question' || raw?.responseStructure === 'paragraph-table-question' || raw?.responseStructure === 'libre'
        ? raw.responseStructure
        : DEFAULT_FLOW_CONFIG.responseStructure,
    clarificationMode: 'recentrer-details',
    metaPolicy: 'refus-sanction-retour',
    visuals: {
      mermaid: raw?.visuals?.mermaid === 'never' || raw?.visuals?.mermaid === 'low' || raw?.visuals?.mermaid === 'medium' || raw?.visuals?.mermaid === 'high'
        ? raw.visuals.mermaid
        : DEFAULT_FLOW_CONFIG.visuals.mermaid,
      tables: raw?.visuals?.tables === 'never' || raw?.visuals?.tables === 'low' || raw?.visuals?.tables === 'medium' || raw?.visuals?.tables === 'high'
        ? raw.visuals.tables
        : DEFAULT_FLOW_CONFIG.visuals.tables,
      statistics: raw?.visuals?.statistics === 'never' || raw?.visuals?.statistics === 'low' || raw?.visuals?.statistics === 'medium' || raw?.visuals?.statistics === 'high'
        ? raw.visuals.statistics
        : DEFAULT_FLOW_CONFIG.visuals.statistics
    },
    adminPriority: 'absolute'
  };
}

function toneDirective(tone: ToneOption): string {
  if (tone === 'narratif-immersif') {
    return 'Use immersive narrative language with clear scene-level continuity and assertive point of view.';
  }
  if (tone === 'technique-froid') {
    return 'Use concise, technical and analytical language with low emotional color.';
  }
  if (tone === 'mix-narratif-technique') {
    return 'Blend immersive narration with technical precision and evidence-driven framing.';
  }

  return 'Use direct, demanding and concrete language that pushes precision.';
}

function structureDirective(structure: StructureOption): string {
  if (structure === 'two-paragraph-question') {
    return 'Default structure: two short paragraphs then one progress-driving question.';
  }
  if (structure === 'paragraph-table-question') {
    return 'Default structure: one paragraph, optional markdown table when needed, then one question.';
  }
  if (structure === 'libre') {
    return 'Structure is flexible but must stay coherent, non-robotic, and simulation-first.';
  }

  return 'Default structure: one paragraph then one progress-driving question.';
}

function normalizeStudentStatus(markCompleted: boolean): 'open' | 'completed' {
  return markCompleted ? 'completed' : 'open';
}

function describeToneForIntro(tone: ToneOption): string {
  if (tone === 'narratif-immersif') {
    return 'immersive et engageante';
  }

  if (tone === 'technique-froid') {
    return 'technique, froide et factuelle';
  }

  if (tone === 'mix-narratif-technique') {
    return 'narrative mais tres analytique';
  }

  return 'directe, exigeante et centree sur les faits';
}

function joinReadableList(items: string[]): string {
  if (items.length === 0) {
    return '';
  }

  if (items.length === 1) {
    return items[0];
  }

  if (items.length === 2) {
    return `${items[0]} et ${items[1]}`;
  }

  return `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`;
}

function summarizeStagesForIntro(stages: string[]): string {
  const sourceStages = stages.length > 0 ? stages : DEFAULT_STAGES;
  const visibleStages = sourceStages.slice(0, 4);
  const suffix = sourceStages.length > visibleStages.length ? ', puis la suite definie par l administrateur' : '';

  return `${sourceStages.length} etape${sourceStages.length > 1 ? 's' : ''}: ${joinReadableList(visibleStages)}${suffix}`;
}

function summarizeCriteriaForIntro(criteria: Array<{ name: string; coefficient: number }>): string {
  if (criteria.length === 0) {
    return 'la clarte du raisonnement, la qualite des preuves et la solidite des decisions';
  }

  const topCriteria = criteria
    .slice()
    .sort((a, b) => b.coefficient - a.coefficient)
    .slice(0, 3)
    .map(item => item.name);

  return joinReadableList(topCriteria);
}

function buildOpeningQuestionFromContext(
  candidateReply: string,
  criteria: Array<{ name: string; coefficient: number }>,
  stages: string[]
): string {
  const replyQuestions = extractQuestions(candidateReply);
  const openingQuestionRaw =
    replyQuestions.length > 0
      ? stripLeadingListMarkers(replyQuestions[replyQuestions.length - 1].replace(/^question\s*:/i, ''))
      : '';

  const lastSentence = openingQuestionRaw
    .split(/(?<=[.?!])\s+/)
    .map(part => part.trim())
    .filter(Boolean)
    .reverse()
    .find(part => part.includes('?'));

  const openingQuestion = (lastSentence ?? openingQuestionRaw)
    .replace(/^bonjour[^.?!]*[.?!]\s*/i, '')
    .replace(/^je suis[^.?!]*[.?!]\s*/i, '')
    .replace(/^mon r[oô]le[^.?!]*[.?!]\s*/i, '')
    .replace(/^dans cette simulation[^.?!]*[.?!]\s*/i, '')
    .replace(/^notre objectif[^.?!]*[.?!]\s*/i, '')
    .replace(/^pour commencer[,\s]*/i, '')
    .trim();

  if (openingQuestion) {
    return openingQuestion;
  }

  const firstStage = (stages[0] ?? DEFAULT_STAGES[0]).trim();
  const primaryCriterion = criteria
    .slice()
    .sort((a, b) => b.coefficient - a.coefficient)[0]?.name;

  if (primaryCriterion) {
    return `je veux une ouverture nette sur l'etape "${firstStage}": presente ton projet en precisant le probleme cible, le segment vise, la solution proposee et la premiere preuve utile liee a ${primaryCriterion}`;
  }

  return 'je veux une ouverture nette: presente ton projet en precisant le probleme cible, le segment vise, la solution proposee et la preuve terrain la plus solide a ce stade';
}

function buildConversationClosureReply(stageName: string): string {
  return `- Statut: simulation terminee pour l'etape finale \"${stageName}\".\n- Conversation cloturee.`;
}

async function generateMentorEvaluationWithOpenAI(
  message: string,
  history: ChatMessage[],
  scriptReference: string,
  simulationFlowConfig: SimulationFlowConfig,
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
  const visualFrequencyText = `Visual frequency controls from admin: Mermaid=${simulationFlowConfig.visuals.mermaid}, Tables=${simulationFlowConfig.visuals.tables}, Statistics=${simulationFlowConfig.visuals.statistics}.`;

  const systemPrompt = [
    'You are a protagonist inside an interactive simulation configured by the admin.',
    'Do not comment the simulation from outside. Live it from inside the scene.',
    'You must strictly follow the provided script and keep the learner in the current stage unless criteria are met.',
    `Persona (admin-defined, authoritative): ${simulationFlowConfig.persona}`,
    `Tone directive (admin-defined): ${toneDirective(simulationFlowConfig.tone)}`,
    `Response structure directive (admin-defined): ${structureDirective(simulationFlowConfig.responseStructure)}`,
    visualFrequencyText,
    `Clarification policy (admin-defined): ${simulationFlowConfig.clarificationMode}.`,
    `Meta policy (admin-defined): ${simulationFlowConfig.metaPolicy}.`,
    'Admin behavior instructions override generic defaults in case of contradiction.',
    'The interview is structured in ordered stages defined by the admin. You must use these stages to conduct the interview.',
    introStage
      ? 'Current stage is introduction: ask simple onboarding questions only.'
      : `Current stage difficulty is ${stageDifficulty} star(s): ${stageDifficulty === 1 ? 'base level, max 4 questions in this star band' : stageDifficulty === 2 ? 'advanced level, 5 to 7 questions in this star band, less generous scoring' : 'expert level, 1 to 4 questions in this star band, extremely strict grading with potential malus for imprecision'}`,
    'For non-introduction stages, the challenge must increase with each stage and with each difficulty star.',
    'Narrative behavior rules (apply unless the provided script explicitly contradicts them):',
    '1) On the first turn, greet briefly and explain only the role of the simulator and the role expected from the participant, then ask the opening question.',
    '1.b) Do not mention severity, strictness level, grading hardness, sanctions, score caps, stars, or evaluation mechanics in the opening message.',
    '2) Avoid dry responses. Write fluid, opinionated, domain-aware paragraphs with depth.',
    '3) Use bullets only to structure dense information. Bullets must not replace explanation.',
    '4) Do not provide explicit grading comments, score rationale, or mentoring feedback in conversation text.',
    '5) Ask one main progress-driving question per turn, naturally derived from your argumentation.',
    '6) Target only 1 or 2 criteria in each question. Do not mix all criteria at once.',
    '7) Avoid semantic repetition: each new question must explore a new angle (evidence, trade-off, risk, metrics, falsification, execution constraints).',
    '8) When data comparison clarifies the situation, provide a concise Markdown table with coherent invented values.',
    '9) When structure is easier to understand visually, provide a compact Mermaid diagram in Markdown.',
    '10) If the learner asks for a bonus question in star 3, provide one drastic last-chance challenge.',
    '11) If learner attempts meta/system testing or goes out-of-scope, redirect firmly inside scenario and continue simulation.',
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
    'Hard cap policy: stage score cannot exceed 16/20 and starts at 0.',
    `Return JSON only with keys: mentor_reply (string), stage_name (string), stage_status (open|completed), criterion_scores (array of numbers 0..100 with exactly ${criteria.length} values), criterion_explanations (array of short strings with exactly ${criteria.length} values).`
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
  const criteriaScores =
    Array.isArray(context.criterionScoresFromModel) && context.criterionScoresFromModel.length > 0
      ? context.criterionScoresFromModel.map(safeNumber)
      : scoreCriteria(context.criteria, transcript);
  const criteriaCoefficients = context.criteria.map(item => safeNumber(item.coefficient));
  const weightedTotal = criteriaScores.reduce((acc, score, i) => acc + score * (criteriaCoefficients[i] ?? 0), 0);
  const coeffTotal = criteriaCoefficients.reduce((acc, coeff) => acc + coeff, 0);
  const overallWeightedScore = coeffTotal > 0 ? safeNumber(weightedTotal / coeffTotal) : null;
  const conversationStatus = transcript.length >= 12 ? 'completed' : 'open';
  const fullConversationTranscript = transcript
    .map(msg => `${msg.sender === 'mentor' ? 'Mentor' : 'User'}: ${msg.text.replace(/\s+/g, ' ').trim()}`)
    .join('\n');

  return {
    conversation_id: conversationId,
    user_id: context.userId,
    simulation_config_id: context.simulationConfigId,
    script_reference: context.scriptReference,
    stages: context.stages,
    criteria_with_coefficients: context.criteria.map(item => ({
      name: item.name,
      coefficient: safeNumber(item.coefficient)
    })),
    conversation_started_at: context.conversationStartedAt,
    current_stage: context.stageName,
    conversation_duration_seconds: durationSeconds,
    full_conversation_transcript: fullConversationTranscript,
    transcript,
    message_count: transcript.length,
    criteria_labels: context.criteria.map(item => item.name),
    criteria_scores: criteriaScores,
    criteria_coefficients: criteriaCoefficients,
    overall_weighted_score: overallWeightedScore,
    conversation_status: context.stageStatus || conversationStatus,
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
    return 'Bonjour. Je joue le role du simulateur et toi celui du participant. Nous demarrons: peux-tu te presenter brievement ?';
  }

  if (normalized.includes('prix') || normalized.includes('cost') || normalized.includes('cout')) {
    return 'Quel est ton modele economique concret (prix, marge estimee, et canal de distribution principal) pour les 6 premiers mois ?';
  }

  if (normalized.includes('prototype') || normalized.includes('test')) {
    return 'Decris ton prochain test terrain: hypothese, methode de test, et indicateur de succes attendu.';
  }

  if (normalized.includes('client') || normalized.includes('user') || normalized.includes('march')) {
    return 'Dans ce scenario, precise ton segment prioritaire: qui est l\'utilisateur principal, quel besoin urgent il a, et pourquoi il choisirait ta solution plutot qu\'une alternative ?';
  }

  return 'Quelle est la prochaine decision strategique que tu prends maintenant, et quel risque principal tu acceptes avec cette decision ?';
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

function extractRoleFromScript(scriptReference: string): string {
  const roleMatch = scriptReference.match(/(?:^|\n)\s*(?:role|r[oô]le)\s*:\s*([^\n]+)/i);
  if (roleMatch && roleMatch[1]) {
    return roleMatch[1].trim().replace(/[.]+$/, '').slice(0, 80);
  }

  const normalized = scriptReference.toLowerCase();
  if (normalized.includes('evaluateur') || normalized.includes('évaluateur')) {
    return 'evaluateur IA strict';
  }
  if (normalized.includes('interviewer') || normalized.includes('intervieweur')) {
    return 'intervieweur IA';
  }

  return 'mentor IA';
}

function extractObjectiveFromScript(scriptReference: string): string {
  const lines = scriptReference
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

  const objectiveLine = lines.find(line => /objectif|goal|mission|but|chercher a faire|cherche a faire/i.test(line));
  if (objectiveLine) {
    const cleaned = objectiveLine.replace(/^(objectif|goal|mission|but)\s*:?\s*/i, '').trim();
    if (cleaned.length > 0) {
      return cleaned.replace(/[.]+$/, '').slice(0, 180);
    }
  }

  const firstMeaningfulLine = lines.find(line => line.length >= 20 && !/^role\s*:/i.test(line) && !/^r[oô]le\s*:/i.test(line));
  if (firstMeaningfulLine) {
    return firstMeaningfulLine.replace(/[.]+$/, '').slice(0, 180);
  }

  return 'conduire cet entretien selon les criteres et etapes definis par l administrateur';
}

function buildRoleBasedKickoffReply(
  scriptReference: string,
  candidateReply: string,
  criteria: Array<{ name: string; coefficient: number }>,
  stages: string[],
  simulationFlowConfig: SimulationFlowConfig
): string {
  const role = extractRoleFromScript(scriptReference);
  const objective = extractObjectiveFromScript(scriptReference);
  const stageSummary = summarizeStagesForIntro(stages);
  const criteriaSummary = summarizeCriteriaForIntro(criteria);
  const postureSummary = `${simulationFlowConfig.persona}, avec une posture ${describeToneForIntro(simulationFlowConfig.tone)}`;
  const firstStage = (stages[0] ?? DEFAULT_STAGES[0]).trim();
  const openingQuestion = buildOpeningQuestionFromContext(candidateReply, criteria, stages);

  return `Bonjour et bienvenue. Je suis ${role}. Cette simulation vise a ${objective}. Elle se deroulera en ${stageSummary}. J'observerai en priorite ${criteriaSummary}. Ma posture sera ${postureSummary}. Nous ouvrons maintenant l'etape "${firstStage}". Pour commencer, ${openingQuestion}`;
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
    .slice(0, 2)
    .map(c => c.name);
  const primaryCriterion = focusCriteria[0] ?? 'la maitrise technique';
  const secondaryCriterion = focusCriteria[1] ?? 'la profondeur analytique';
  const lastChance = starLevel === 3 && isLastChanceRequest(lastUserMessage);

  const stage = stageName.toLowerCase();
  const userHasNumbers = /\d/.test(lastUserMessage);

  const introPool = [
    'Quel probleme precis resolves-tu, pour quel segment client unique, et quel signal concret prouve que ce probleme est prioritaire ?'
  ];
  const star1Pool = [
    `Critere cible: ${primaryCriterion}. Quelle hypothese centrale testes-tu dans cette etape, et quelle mesure objective vas-tu suivre pour la valider ?`,
    'Quel est le risque numero 1 de ta proposition actuelle, et quelle action preventive immediate mets-tu en place ?'
  ];
  const star2Pool = [
    `Criteres cibles: ${primaryCriterion} et ${secondaryCriterion}. Si ton hypothese principale est fausse, quel plan alternatif actives-tu sous 7 jours, avec quel cout et quel impact attendu ?`,
    'Donne un scenario chiffre de test terrain: taille d echantillon, seuil de succes, et decision go/no-go associee.'
  ];
  const star3Pool = [
    'Defends ton choix face a un investisseur sceptique: quelle preuve falsifiable presentes-tu, quel contre-argument anticipes-tu, et a partir de quel seuil tu pivotes ?',
    'Fais une analyse de sensibilite: quels 2 parametres peuvent faire echouer ton modele, de combien, et quel mecanisme de mitigation maintient la viabilite ?',
    `Critere cible: ${primaryCriterion}. Quelle hypothese implicite de ton raisonnement casserait entierement ta conclusion si elle etait fausse, et par quel test la refutes-tu en moins de 10 jours ?`
  ];
  const lastChancePool = [
    `Derniere chance. Criteres cibles: ${primaryCriterion} et ${secondaryCriterion}. Donne un protocole discriminant qui ferait abandonner ta solution sans ambiguite: variable observee, seuil d echec, taille minimale d echantillon et decision irreversible associee.`,
    `Question bonus, niveau drastique. Quel usage expert de jargon, quel indicateur avance et quel mecanisme causal dois-tu prouver simultanement pour defendre ton hypothese sans angle mort ?`
  ];

  const stageSpecific = stage.includes('validation')
    ? ['Quel protocole d experimentation elimine le biais de confirmation dans ta validation, et quel resultat invaliderait explicitement ta solution ?']
    : stage.includes('exploration')
      ? ['Quelle preuve terrain differencie un besoin reel d une preference declaree, et comment la mesures-tu sans auto-selection ?']
      : [];

  const pool = isIntroductionStage(stageName)
    ? introPool
    : lastChance
      ? [...stageSpecific, ...lastChancePool]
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
  const sanitized = sanitizeMentorReplyText(reply);
  const compact = sanitized.replace(/\s+/g, ' ').trim();
  if (!compact) {
    return reply;
  }

  return compact
    .replace(/\bQuestion\s*:\s*Question\s*:/gi, 'Question:')
    .replace(/\bPoint de focus\s*:\s*/gi, '')
    .trim();
}

function enforceExpertNonRepetitiveReply(
  reply: string,
  history: ChatMessage[],
  criteria: Array<{ name: string; coefficient: number }>,
  stageName: string,
  starLevel: 1 | 2 | 3,
  userMessage: string
): string {
  const hasMentorMessage = history.some(msg => msg.sender === 'mentor');
  if (!hasMentorMessage) {
    return reply;
  }

  if (isSystemTestingAttempt(userMessage)) {
    return buildMetaRedirectQuestion(stageName, starLevel);
  }

  const previousQuestions = getMentorQuestionHistory(history);
  const currentQuestions = extractQuestions(reply);
  const currentMainQuestion = currentQuestions[currentQuestions.length - 1] ?? '';

  const superficialSignals = [
    'peux tu expliquer',
    'pouvez vous expliquer',
    'quelle est la prochaine decision',
    'quels sont les risques potentiels',
    'quel risque principal',
    'poursuivons la simulation'
  ];
  const expertMarkers = ['preuve', 'falsifiable', 'protocole', 'seuil', 'metrique', 'metric', 'echantillon', 'cohorte', 'cout', 'impact', 'go/no-go', 'biais', 'mitigation'];
  const normalizedCurrent = normalizeTextForCompare(currentMainQuestion);
  const seemsSuperficial = superficialSignals.some(signal => normalizedCurrent.includes(signal));
  const lacksExpertMarker = !expertMarkers.some(marker => normalizedCurrent.includes(marker));
  const repeated = isRepeatedQuestion(currentMainQuestion, previousQuestions);

  if (!repeated && !seemsSuperficial && !lacksExpertMarker && currentMainQuestion) {
    return formatMentorReply(reply);
  }

  const expertQuestion = pickExpertQuestion(stageName, starLevel, criteria, previousQuestions, userMessage);
  return formatMentorReply(`Pour avancer dans la simulation sans rester au niveau declaratif, j'ai besoin d'un element discriminant. ${expertQuestion}`);
}

function enforceConversationReplyRules(
  reply: string,
  history: ChatMessage[],
  scriptReference: string,
  criteria: Array<{ name: string; coefficient: number }>,
  stages: string[],
  simulationFlowConfig: SimulationFlowConfig
): string {
  // The LLM is instructed via system prompt to open correctly on turn 1.
  // We no longer impose a hardcoded intro formula here.
  return formatMentorReply(reply);
}

function computeStageScore20(
  criteria: Array<{ name: string; coefficient: number }>,
  criterionScores100: number[]
): number {
  if (criteria.length === 0 || criterionScores100.length === 0) {
    return 0;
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
    return 0;
  }

  return clamp(weighted / weightSum, 0, 16);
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
  const simulationConfigId = Number.isFinite(body.simulationConfigId) ? Number(body.simulationConfigId) : null;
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
  const simulationFlowConfig = normalizeSimulationFlowConfig(body.simulationFlowConfig);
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
    simulationFlowConfig,
    criteria,
    stages,
    currentProgress
  );
  const autoCompleted = isConversationComplete(history, stages);
  const shouldCloseConversation = markCompleted || autoCompleted;
  const rawReply = openAIEvaluation?.reply ?? buildMentorReply(message, history);
  const baseReply = enforceConversationReplyRules(rawReply, history, scriptReference, criteria, stages, simulationFlowConfig);
  const mentorReply = shouldCloseConversation
    ? buildConversationClosureReply(currentProgress.stageName)
    : enforceExpertNonRepetitiveReply(
        baseReply,
        history,
        criteria,
        currentProgress.stageName,
        currentProgress.starLevel,
        message
      );
  const transcript: ChatMessage[] = [...history, { sender: 'mentor', text: mentorReply }];
  const strictAssessment = evaluationTriggered
    ? scoreCriteriaStrict(
        criteria,
        transcript,
        previousCriterionScores,
        openAIEvaluation?.criterionScores ?? scoreCriteria(criteria, transcript),
        openAIEvaluation?.criterionExplanations ?? [],
        currentProgress.stageName,
        stages,
        currentProgress.starLevel,
        true
      )
    : scoreCriteriaStrict(
        criteria,
        transcript,
        previousCriterionScores,
        openAIEvaluation?.criterionScores ?? scoreCriteria(criteria, transcript),
        openAIEvaluation?.criterionExplanations ?? [],
        currentProgress.stageName,
        stages,
        currentProgress.starLevel,
        false
      );
  const responseCriterionScores = strictAssessment.scores;
  const responseCriterionExplanations = strictAssessment.explanations;
  const stageName = currentProgress.stageName;
  const stageScore20 = Number(computeStageScore20(criteria, responseCriterionScores).toFixed(1));
  const stageStatus = normalizeStudentStatus(shouldCloseConversation);

  if (conversationId) {
    await persistConversation(conversationId, transcript, message, mentorReply, {
      userId,
      simulationConfigId,
      conversationStartedAt,
      criteria,
      stages,
      scriptReference,
      stageName,
      stageStatus,
      criterionScoresFromModel: responseCriterionScores
    });
  }

  return res.status(200).json({
    reply: mentorReply,
    criterionScores: responseCriterionScores,
    criterionExplanations: responseCriterionExplanations,
    stageName,
    starLevel: currentProgress.starLevel,
    evaluationTriggered,
    stageScore20,
    conversationStatus: stageStatus
  });
}
