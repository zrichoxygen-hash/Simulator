-- Add stages and criteria columns to promptid table
alter table public.promptid
  add column if not exists stages jsonb default '[]'::jsonb,
  add column if not exists criteria jsonb default '[]'::jsonb;
