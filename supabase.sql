-- Pega todo esto en Supabase > SQL Editor y pulsa Run (una sola vez).
create table public.records (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  updated_at bigint not null,
  synced_at timestamptz not null default now(),
  data jsonb not null,
  primary key (user_id, id)
);
create index records_sync on public.records (user_id, synced_at);

-- Privacidad: cada persona solo puede ver y tocar sus propios registros.
alter table public.records enable row level security;
create policy "solo mis datos" on public.records for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.records to authenticated;

-- El servidor marca la hora de cada cambio y descarta versiones más antiguas.
create function public.records_stamp() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then return null; end if;
  new.synced_at := now();
  return new;
end $$;
create trigger records_stamp before insert or update on public.records
  for each row execute function public.records_stamp();
