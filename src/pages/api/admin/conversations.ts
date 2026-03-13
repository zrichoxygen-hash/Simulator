import type { NextApiRequest, NextApiResponse } from 'next';

type ConversationRow = {
  conversation_id: string;
  message_count: number;
  user_id?: string | null;
  script_reference?: string | null;
  current_stage?: string | null;
  overall_weighted_score?: number | null;
  conversation_status?: string | null;
  conversation_duration_seconds?: number | null;
  criterion_1_coefficient?: number | null;
  criterion_2_coefficient?: number | null;
  criterion_3_coefficient?: number | null;
  criterion_4_coefficient?: number | null;
  criterion_5_coefficient?: number | null;
  criterion_1_score?: number | null;
  criterion_2_score?: number | null;
  criterion_3_score?: number | null;
  criterion_4_score?: number | null;
  criterion_5_score?: number | null;
  criteria_labels?: string[] | null;
  criteria_scores?: number[] | null;
  criteria_coefficients?: number[] | null;
  transcript?: Array<{ sender: 'mentor' | 'user'; text: string }> | null;
  last_user_message: string | null;
  last_mentor_reply: string | null;
  updated_at: string;
};

type ConversationsResponse = {
  conversations: ConversationRow[];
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

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ConversationsResponse | { error: string }>
) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl = readEnv('SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'EXT_PUBLIC_SUPABASE_URL');
  const supabaseKey = readEnv(
    'SUPABASE_SERVICE_ROLE_KEY',
    'SUPABASE_SECRET_KEY',
    'SUPABASE_ANON_KEY',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY'
  );
  const tableName = readEnv('SUPABASE_CHAT_TABLE') || 'simulation_chat_logs';

  if (!supabaseUrl || !supabaseKey) {
    return res.status(500).json({ error: 'Supabase environment variables are missing' });
  }

  const rawLimit = Number.parseInt(String(req.query.limit ?? '50'), 10);
  const limit = Number.isNaN(rawLimit) ? 50 : Math.max(1, Math.min(rawLimit, 200));
  const endpoint = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/${tableName}?select=*&order=updated_at.desc&limit=${limit}`;

  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`
      }
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: 'Failed to fetch conversations from Supabase' });
    }

    const rows = (await response.json()) as Record<string, unknown>[];
    const conversations: ConversationRow[] = rows.map(row => ({
      conversation_id: String(row.conversation_id ?? ''),
      message_count: Number(row.message_count ?? 0),
      user_id: typeof row.user_id === 'string' ? row.user_id : null,
      script_reference: typeof row.script_reference === 'string' ? row.script_reference : null,
      current_stage: typeof row.current_stage === 'string' ? row.current_stage : null,
      overall_weighted_score: typeof row.overall_weighted_score === 'number' ? row.overall_weighted_score : null,
      conversation_status: typeof row.conversation_status === 'string' ? row.conversation_status : null,
      conversation_duration_seconds:
        typeof row.conversation_duration_seconds === 'number' ? row.conversation_duration_seconds : null,
      criterion_1_coefficient:
        typeof row.criterion_1_coefficient === 'number' ? row.criterion_1_coefficient : null,
      criterion_2_coefficient:
        typeof row.criterion_2_coefficient === 'number' ? row.criterion_2_coefficient : null,
      criterion_3_coefficient:
        typeof row.criterion_3_coefficient === 'number' ? row.criterion_3_coefficient : null,
      criterion_4_coefficient:
        typeof row.criterion_4_coefficient === 'number' ? row.criterion_4_coefficient : null,
      criterion_5_coefficient:
        typeof row.criterion_5_coefficient === 'number' ? row.criterion_5_coefficient : null,
      criterion_1_score: typeof row.criterion_1_score === 'number' ? row.criterion_1_score : null,
      criterion_2_score: typeof row.criterion_2_score === 'number' ? row.criterion_2_score : null,
      criterion_3_score: typeof row.criterion_3_score === 'number' ? row.criterion_3_score : null,
      criterion_4_score: typeof row.criterion_4_score === 'number' ? row.criterion_4_score : null,
      criterion_5_score: typeof row.criterion_5_score === 'number' ? row.criterion_5_score : null,
      criteria_labels: Array.isArray(row.criteria_labels)
        ? row.criteria_labels.filter((v): v is string => typeof v === 'string')
        : null,
      criteria_scores: Array.isArray(row.criteria_scores)
        ? row.criteria_scores.filter((v): v is number => typeof v === 'number')
        : null,
      criteria_coefficients: Array.isArray(row.criteria_coefficients)
        ? row.criteria_coefficients.filter((v): v is number => typeof v === 'number')
        : null,
      transcript: Array.isArray(row.transcript)
        ? row.transcript
            .filter(
              (msg): msg is { sender: 'mentor' | 'user'; text: string } =>
                typeof msg === 'object' &&
                msg !== null &&
                (msg as { sender?: unknown }).sender !== undefined &&
                ((msg as { sender?: unknown }).sender === 'mentor' ||
                  (msg as { sender?: unknown }).sender === 'user') &&
                typeof (msg as { text?: unknown }).text === 'string'
            )
            .map(msg => ({ sender: msg.sender, text: msg.text }))
        : null,
      last_user_message: typeof row.last_user_message === 'string' ? row.last_user_message : null,
      last_mentor_reply: typeof row.last_mentor_reply === 'string' ? row.last_mentor_reply : null,
      updated_at: String(row.updated_at ?? '')
    }));

    return res.status(200).json({ conversations });
  } catch {
    return res.status(500).json({ error: 'Unexpected server error while fetching conversations' });
  }
}
