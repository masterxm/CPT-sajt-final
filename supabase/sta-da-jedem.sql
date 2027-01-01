-- Run once in the Supabase SQL editor (safe to run again).
-- Šta da jedem: grupe i glasovi za /apps/sta-da-jedem.

create table if not exists public.sdj_groups (
  code        text primary key,
  name        text not null,
  options     jsonb not null default '[]',   -- ponuđena jela [{n, e}]
  admin_hash  text not null,                 -- ko sme da vrti
  spin        jsonb,                         -- poslednji rezultat, null dok traje glasanje
  spin_count  integer not null default 0,
  place_options    jsonb not null default '[]',   -- točak "Odakle?"
  place_spin       jsonb,
  place_spin_count integer not null default 0,
  round        integer not null default 1,     -- redni broj kruga
  history      jsonb not null default '[]',    -- šta se skoro jelo [{n, at}]
  last_used_at timestamptz not null default now(),
  game         jsonb,                          -- igra "Za ili odbaci"
  game_version integer not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists public.sdj_members (
  group_code  text not null references public.sdj_groups (code) on delete cascade,
  member_hash text not null,
  public_id   uuid not null default gen_random_uuid(),
  name        text not null,
  name_key    text not null,                 -- ime malim slovima
  picks       jsonb not null default '[]',
  places      jsonb not null default '[]',
  vetoes      jsonb not null default '{}',
  ballot      jsonb,                         -- glas u igri {game, spin, za}
  created_at  timestamptz not null default now(),
  primary key (group_code, member_hash),
  constraint sdj_members_name_unique unique (group_code, name_key)
);

-- Tabelama pristupa samo Netlify funkcija (service role ključ). Pregledač nema pristup.
alter table public.sdj_groups  enable row level security;
alter table public.sdj_members enable row level security;
revoke all on public.sdj_groups, public.sdj_members from anon, authenticated;
grant select, insert, update, delete on public.sdj_groups, public.sdj_members to service_role;
