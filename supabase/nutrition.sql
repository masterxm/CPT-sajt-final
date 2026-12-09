-- Run once in the Supabase SQL editor (safe to run again).
-- Meals remembered by CPT Kalorije, so they can be added again with one click.
create table if not exists nutrition_meals (
  id         uuid primary key default gen_random_uuid(),
  key        text not null unique,          -- lowercased name, so "Ovsena kaša" and "ovsena kaša" are one meal
  name       text not null,
  kcal       integer not null,
  protein    numeric(6,1) not null,
  items      jsonb not null default '[]',   -- [{ name, amount, kcal, protein }]
  use_count  integer not null default 1,
  last_used  timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Only the Netlify function (service role key) touches this table.
alter table nutrition_meals enable row level security;
