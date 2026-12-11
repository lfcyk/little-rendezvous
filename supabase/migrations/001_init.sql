-- little rendezvous: guests, friendships and encounters.
-- The game server connects with the service-role key; browsers never query
-- these tables directly, so row level security is enabled with no policies.

create extension if not exists pgcrypto;

create table if not exists public.guests (
  id          uuid primary key default gen_random_uuid(),
  token_hash  text not null unique,
  name        text not null,
  created_at  timestamptz not null default now()
);

create table if not exists public.friendships (
  user_a      uuid not null references public.guests(id) on delete cascade,
  user_b      uuid not null references public.guests(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);
create index if not exists friendships_user_b_idx on public.friendships (user_b);

create table if not exists public.encounters (
  id          bigint generated always as identity primary key,
  user_a      uuid not null references public.guests(id) on delete cascade,
  user_b      uuid not null references public.guests(id) on delete cascade,
  layout_id   text not null,
  completed   boolean not null default false,
  created_at  timestamptz not null default now()
);

alter table public.guests      enable row level security;
alter table public.friendships enable row level security;
alter table public.encounters  enable row level security;
