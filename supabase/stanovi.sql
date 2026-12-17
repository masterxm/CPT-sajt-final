-- Run once in the Supabase SQL editor (safe to run again).
-- CPT Stanovi: apartments for rent found by backend/stanovi-check.mts every 10 minutes.
create table if not exists apartments (
  id           text primary key,            -- "source:listing id", e.g. "4zida:65f1c0..." or "kp:123456"
  source       text,                        -- 4zida, kp, cityexpert, oglasi, halooglasi, nekretnine
  url          text,
  title        text,
  price        numeric,                     -- EUR per month
  price_before numeric,                     -- price before the last drop, if it dropped
  m2           numeric,
  rooms        numeric,                     -- 0.5 = garsonjera, 1.5 = jednoiposoban...
  structure    text,
  floor        integer,                     -- -1 suteren, 0 prizemlje
  total_floors integer,
  furnished    text,                        -- yes | no | semi
  pets_allowed boolean,
  advertiser   text,                        -- agencija | vlasnik
  location     text,
  district     text,                        -- Novi Beograd | Bežanija | Banovo brdo | Zemun
  image_url    text,
  extra        text,
  posted_at    timestamptz,                 -- posting date on the site, when the site gives one
  area         text[] not null default '{}',-- neighbourhood word stems, to spot the same flat on two sites
  duplicate_of text,                        -- id of the first listing of the same flat
  first_seen   timestamptz not null default now(),
  last_seen    timestamptz,
  removed_at   timestamptz                  -- gone from the site or no longer matching; null = active
);

create index if not exists apartments_removed_at on apartments (removed_at);

-- One row with the checker's own state.
create table if not exists stanovi_meta (
  id               integer primary key default 1 check (id = 1),
  initialized      boolean not null default false,
  last_error_alert jsonb not null default '{}',
  last_run_at      timestamptz,
  last_result      jsonb
);

-- Only the Netlify functions (service role key) touch these tables.
alter table apartments enable row level security;
alter table stanovi_meta enable row level security;
