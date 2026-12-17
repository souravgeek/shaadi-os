-- Same table as the direct PostgreSQL backend. Preserve any existing document.
begin;
create table if not exists public.shaadi_store (
  key text primary key,
  doc jsonb not null,
  version bigint not null,
  updated_at timestamptz not null default now()
);

-- One document contains multiple families' private data. Only the server may
-- access it, after enforcing the application's membership checks.
alter table public.shaadi_store enable row level security;
revoke all on table public.shaadi_store from public, anon, authenticated;
grant usage on schema public to service_role;
grant select, insert, update on table public.shaadi_store to service_role;
notify pgrst, 'reload schema';
commit;
