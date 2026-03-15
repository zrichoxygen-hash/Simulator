import React, { useEffect, useMemo, useState } from 'react';

type ConversationRow = {
  conversation_id: string;
  message_count: number;
  user_id?: string | null;
  simulation_config_id?: number | null;
  conversation_started_at?: string | null;
  script_reference?: string | null;
  stages?: string[] | null;
  criteria_with_coefficients?: Array<{ name?: string; coefficient?: number }> | null;
  current_stage?: string | null;
  overall_weighted_score?: number | null;
  conversation_status?: string | null;
  conversation_duration_seconds?: number | null;
  criteria_labels?: string[] | null;
  criteria_scores?: number[] | null;
  criteria_coefficients?: number[] | null;
  transcript?: Array<{ sender: 'mentor' | 'user'; text: string }> | null;
  full_conversation_transcript?: string | null;
  last_user_message: string | null;
  last_mentor_reply: string | null;
  updated_at: string;
};

function formatDuration(seconds: number | null | undefined): string {
  if (!Number.isFinite(seconds ?? NaN) || (seconds ?? 0) < 0) {
    return '0s';
  }

  const total = Math.floor(seconds ?? 0);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

function getCriterionInfo(row: ConversationRow, index: number): { name: string; score: number | null; coefficient: number | null } {
  const names = row.criteria_labels ?? [];
  const scores = row.criteria_scores ?? [];
  const coeffs = row.criteria_coefficients ?? [];

  return {
    name: names[index] ?? `Critere ${index + 1}`,
    score: typeof scores[index] === 'number' ? scores[index] : null,
    coefficient: typeof coeffs[index] === 'number' ? coeffs[index] : null
  };
}

const SessionLogs: React.FC = () => {
  const [rows, setRows] = useState<ConversationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userFilter, setUserFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'completed'>('all');
  const [minScoreFilter, setMinScoreFilter] = useState('');
  const [fromDateFilter, setFromDateFilter] = useState('');
  const [toDateFilter, setToDateFilter] = useState('');
  const [selected, setSelected] = useState<ConversationRow | null>(null);

  const fetchRows = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/admin/conversations?limit=50');
      if (!response.ok) {
        throw new Error('Failed to fetch conversations');
      }

      const data = (await response.json()) as { conversations?: ConversationRow[] };
      setRows(Array.isArray(data.conversations) ? data.conversations : []);
    } catch {
      setError('Unable to load conversation logs from Supabase.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRows();
  }, []);

  const tableRows = useMemo(() => {
    return rows.filter(row => {
      if (userFilter.trim()) {
        const user = (row.user_id ?? 'anonymous').toLowerCase();
        if (!user.includes(userFilter.trim().toLowerCase())) {
          return false;
        }
      }

      if (statusFilter !== 'all' && (row.conversation_status ?? 'open') !== statusFilter) {
        return false;
      }

      if (minScoreFilter.trim()) {
        const min = Number(minScoreFilter);
        if (Number.isFinite(min)) {
          const score = row.overall_weighted_score ?? -1;
          if (score < min) {
            return false;
          }
        }
      }

      if (fromDateFilter) {
        const rowTime = new Date(row.updated_at).getTime();
        const fromTime = new Date(fromDateFilter).getTime();
        if (Number.isFinite(rowTime) && Number.isFinite(fromTime) && rowTime < fromTime) {
          return false;
        }
      }

      if (toDateFilter) {
        const rowTime = new Date(row.updated_at).getTime();
        const toTime = new Date(toDateFilter).getTime();
        if (Number.isFinite(rowTime) && Number.isFinite(toTime) && rowTime > toTime) {
          return false;
        }
      }

      return true;
    });
  }, [rows, userFilter, statusFilter, minScoreFilter, fromDateFilter, toDateFilter]);

  const selectedTranscript = useMemo(() => {
    if (!selected) {
      return [] as Array<{ sender: 'mentor' | 'user'; text: string }>;
    }

    if (Array.isArray(selected.transcript) && selected.transcript.length > 0) {
      return selected.transcript;
    }

    const fallback: Array<{ sender: 'mentor' | 'user'; text: string }> = [];
    if (selected.last_user_message) {
      fallback.push({ sender: 'user', text: selected.last_user_message });
    }
    if (selected.last_mentor_reply) {
      fallback.push({ sender: 'mentor', text: selected.last_mentor_reply });
    }
    return fallback;
  }, [selected]);

  return (
    <div className="bg-[#334155] border border-slate-700 rounded-2xl shadow-2xl backdrop-blur p-6">
      <h2 className="text-xl font-semibold mb-4">Simulation Session Logs & Advanced Filters</h2>
      <div className="flex gap-4 mb-6 flex-wrap">
        <input
          value={userFilter}
          onChange={e => setUserFilter(e.target.value)}
          placeholder="Filter user_id"
          className="px-4 py-2 bg-[#1E293B] border border-slate-600 rounded-full text-[#E2E8F0] text-sm focus:outline-none"
        />
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value as 'all' | 'open' | 'completed')}
          className="px-4 py-2 bg-[#1E293B] border border-slate-600 rounded-full text-[#E2E8F0] text-sm focus:outline-none"
        >
          <option value="all">All statuses</option>
          <option value="open">Open</option>
          <option value="completed">Completed</option>
        </select>
        <input
          value={minScoreFilter}
          onChange={e => setMinScoreFilter(e.target.value)}
          type="number"
          min="0"
          max="100"
          placeholder="Min score"
          className="w-28 px-4 py-2 bg-[#1E293B] border border-slate-600 rounded-full text-[#E2E8F0] text-sm focus:outline-none"
        />
        <input
          value={fromDateFilter}
          onChange={e => setFromDateFilter(e.target.value)}
          type="datetime-local"
          className="px-4 py-2 bg-[#1E293B] border border-slate-600 rounded-full text-[#E2E8F0] text-sm focus:outline-none"
        />
        <input
          value={toDateFilter}
          onChange={e => setToDateFilter(e.target.value)}
          type="datetime-local"
          className="px-4 py-2 bg-[#1E293B] border border-slate-600 rounded-full text-[#E2E8F0] text-sm focus:outline-none"
        />
        <button
          onClick={fetchRows}
          className="px-4 py-2 bg-[#1E293B] border border-slate-600 rounded-full text-[#E2E8F0] text-sm hover:bg-slate-700"
        >
          Refresh
        </button>
        <button
          onClick={() => {
            setUserFilter('');
            setStatusFilter('all');
            setMinScoreFilter('');
            setFromDateFilter('');
            setToDateFilter('');
          }}
          className="px-4 py-2 bg-transparent border border-slate-600 rounded-full text-[#E2E8F0] text-sm hover:bg-slate-700"
        >
          Reset Filters
        </button>
        {loading && <span className="text-sm text-slate-300 self-center">Loading conversations...</span>}
        {error && <span className="text-sm text-red-300 self-center">{error}</span>}
      </div>
      <div className="overflow-x-auto max-h-96 overflow-y-auto">
        <table className="w-full text-[#E2E8F0] text-sm">
          <thead className="sticky top-0 bg-[#1E293B]">
            <tr>
              <th className="text-left py-3 px-4">User ID</th>
              <th className="text-left py-3 px-4">Conversation ID</th>
              <th className="text-left py-3 px-4">Config ID</th>
              <th className="text-left py-3 px-4">Stage</th>
              <th className="text-left py-3 px-4">Status</th>
              <th className="text-left py-3 px-4">Overall Score</th>
              <th className="text-left py-3 px-4">Started At</th>
              <th className="text-left py-3 px-4">Duration</th>
              <th className="text-left py-3 px-4">Messages</th>
              <th className="text-left py-3 px-4">Critere 1</th>
              <th className="text-left py-3 px-4">Critere 2</th>
              <th className="text-left py-3 px-4">Critere 3</th>
              <th className="text-left py-3 px-4">Critere 4</th>
              <th className="text-left py-3 px-4">Critere 5</th>
              <th className="text-left py-3 px-4">Simulation Script</th>
              <th className="text-left py-3 px-4">Stages</th>
              <th className="text-left py-3 px-4">Criteres + Coefs</th>
              <th className="text-left py-3 px-4">Last User Message</th>
              <th className="text-left py-3 px-4">Updated At</th>
            </tr>
          </thead>
          <tbody>
            {!loading && tableRows.length === 0 && (
              <tr className="border-t border-slate-700">
                <td className="py-3 px-4 text-slate-300" colSpan={19}>
                  No conversations found.
                </td>
              </tr>
            )}
            {tableRows.map(row => (
              <tr
                key={row.conversation_id}
                className="hover:bg-[#38BDF8]/10 border-t border-slate-700 cursor-pointer"
                onClick={() => setSelected(row)}
              >
                <td className="py-3 px-4 font-mono text-xs">{row.user_id ?? 'anonymous'}</td>
                <td className="py-3 px-4 font-mono text-xs">{row.conversation_id}</td>
                <td className="py-3 px-4 font-mono text-xs">{row.simulation_config_id ?? '-'}</td>
                <td className="py-3 px-4">{row.current_stage ?? 'N/A'}</td>
                <td className="py-3 px-4">
                  {(() => {
                    const s = row.conversation_status ?? 'open';
                    const cls = s === 'completed' ? 'bg-emerald-900/40 text-emerald-300 border border-emerald-600' : 'bg-blue-900/40 text-blue-300 border border-blue-600';
                    return <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${cls}`}>{s}</span>;
                  })()}
                </td>
                <td className="py-3 px-4">{row.overall_weighted_score ?? '-'}</td>
                <td className="py-3 px-4">{row.conversation_started_at ? new Date(row.conversation_started_at).toLocaleString() : '-'}</td>
                <td className="py-3 px-4">{formatDuration(row.conversation_duration_seconds ?? 0)}</td>
                <td className="py-3 px-4">{row.message_count}</td>
                {[0, 1, 2, 3, 4].map(i => {
                  const c = getCriterionInfo(row, i);
                  return (
                    <td key={`${row.conversation_id}-criterion-${i}`} className="py-3 px-4">
                      <div className="max-w-[220px] truncate text-xs text-slate-300" title={c.name}>
                        {c.name}
                      </div>
                      <div>{c.score ?? '-'} / {c.coefficient ?? '-'}</div>
                    </td>
                  );
                })}
                <td className="py-3 px-4 max-w-[280px] truncate" title={row.script_reference ?? ''}>
                  {row.script_reference ?? 'N/A'}
                </td>
                <td className="py-3 px-4 max-w-[220px] truncate" title={(row.stages ?? []).join(' > ')}>
                  {(row.stages ?? []).length > 0 ? (row.stages ?? []).join(' > ') : 'N/A'}
                </td>
                <td
                  className="py-3 px-4 max-w-[280px] truncate"
                  title={
                    Array.isArray(row.criteria_with_coefficients)
                      ? row.criteria_with_coefficients
                          .map(item => `${item.name ?? 'critere'} (${item.coefficient ?? '-'})`)
                          .join(', ')
                      : ''
                  }
                >
                  {Array.isArray(row.criteria_with_coefficients) && row.criteria_with_coefficients.length > 0
                    ? row.criteria_with_coefficients
                        .map(item => `${item.name ?? 'critere'} (${item.coefficient ?? '-'})`)
                        .join(', ')
                    : 'N/A'}
                </td>
                <td className="py-3 px-4 max-w-[320px] truncate" title={row.last_user_message ?? ''}>
                  {row.last_user_message ?? 'N/A'}
                </td>
                <td className="py-3 px-4">{new Date(row.updated_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {selected && (
        <div className="mt-6 border border-slate-700 rounded-xl bg-[#1E293B] p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-lg font-semibold">Conversation Detail</h3>
            <button
              onClick={() => setSelected(null)}
              className="px-3 py-1 border border-slate-600 rounded-md text-sm hover:bg-slate-700"
            >
              Close
            </button>
          </div>
          <p className="text-sm text-slate-300 mb-2">
            <span className="font-mono">{selected.conversation_id}</span> - user: {selected.user_id ?? 'anonymous'}
          </p>
          <p className="text-sm text-slate-300 mb-2">simulation config id: {selected.simulation_config_id ?? 'N/A'}</p>
          <p className="text-sm text-slate-300 mb-2">stage: {selected.current_stage ?? 'N/A'}</p>
          <p className="text-sm text-slate-300 mb-4">
            script: {selected.script_reference ?? 'N/A'}
          </p>
          {selected.full_conversation_transcript && (
            <div className="mb-4">
              <p className="text-sm text-slate-300 mb-2">transcript complet (texte):</p>
              <pre className="text-xs text-slate-100 whitespace-pre-wrap bg-[#0B1220] border border-slate-700 rounded-lg p-3 max-h-48 overflow-auto">{selected.full_conversation_transcript}</pre>
            </div>
          )}
          <p className="text-sm text-slate-300 mb-2">
            stages: {(selected.stages ?? []).length > 0 ? (selected.stages ?? []).join(' > ') : 'N/A'}
          </p>
          <p className="text-sm text-slate-300 mb-4">
            criteres + coefficients:{' '}
            {Array.isArray(selected.criteria_with_coefficients) && selected.criteria_with_coefficients.length > 0
              ? selected.criteria_with_coefficients
                  .map(item => `${item.name ?? 'critere'} (${item.coefficient ?? '-'})`)
                  .join(', ')
              : 'N/A'}
          </p>
          <div className="space-y-2 max-h-72 overflow-y-auto pr-2">
            {selectedTranscript.length === 0 && <p className="text-sm text-slate-300">No transcript available.</p>}
            {selectedTranscript.map((msg, idx) => (
              <div key={idx} className="p-3 rounded-lg bg-[#0F172A] border border-slate-700">
                <p className="text-xs text-cyan-300 mb-1">{msg.sender}</p>
                <p className="text-sm text-slate-100 whitespace-pre-wrap">{msg.text}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default SessionLogs;