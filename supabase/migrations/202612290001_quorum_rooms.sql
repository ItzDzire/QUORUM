create table public.quorum_rooms (
  id uuid primary key,
  revision bigint not null default 0,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  created_at timestamptz not null default now()
);
alter table public.quorum_rooms enable row level security;
revoke all on public.quorum_rooms from public, anon, authenticated;
grant select, insert, update on public.quorum_rooms to service_role;
