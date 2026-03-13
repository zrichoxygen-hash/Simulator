-- Add KPI columns to support admin dashboard requirements.
-- One row per conversation is preserved by conversation_id primary key/unique.

alter table public.simulation_chat_logs
  add column if not exists user_id text,
  add column if not exists script_reference text,
  add column if not exists conversation_status text default 'open',
  add column if not exists current_stage text,
  add column if not exists overall_weighted_score integer,
  add column if not exists conversation_started_at timestamptz,
  add column if not exists conversation_duration_seconds integer default 0,
  add column if not exists criteria_labels jsonb default '[]'::jsonb,
  add column if not exists criteria_scores jsonb default '[]'::jsonb,
  add column if not exists criteria_coefficients jsonb default '[]'::jsonb,
  add column if not exists criterion_1_coefficient integer,
  add column if not exists criterion_2_coefficient integer,
  add column if not exists criterion_3_coefficient integer,
  add column if not exists criterion_4_coefficient integer,
  add column if not exists criterion_5_coefficient integer,
  add column if not exists criterion_1_score integer,
  add column if not exists criterion_2_score integer,
  add column if not exists criterion_3_score integer,
  add column if not exists criterion_4_score integer,
  add column if not exists criterion_5_score integer;

create index if not exists idx_simulation_chat_logs_user_id
  on public.simulation_chat_logs(user_id);

create index if not exists idx_simulation_chat_logs_updated_at
  on public.simulation_chat_logs(updated_at desc);
