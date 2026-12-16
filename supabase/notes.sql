create table if not exists public.notes (
    id uuid primary key default gen_random_uuid(),
    title text not null default '',
    content text not null default '',
    user_id uuid not null references auth.users (id) on delete cascade,
    color text not null default '#5B8DEF',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists notes_user_id_idx
    on public.notes (user_id);

create or replace function public.set_notes_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists notes_set_updated_at on public.notes;
create trigger notes_set_updated_at
    before update on public.notes
    for each row
    execute function public.set_notes_updated_at();

alter table public.notes enable row level security;

revoke all on table public.notes from public, anon;
grant select, insert, update, delete on table public.notes to authenticated;

drop policy if exists "Users can read their own notes" on public.notes;
create policy "Users can read their own notes"
    on public.notes
    for select
    to authenticated
    using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own notes" on public.notes;
create policy "Users can create their own notes"
    on public.notes
    for insert
    to authenticated
    with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own notes" on public.notes;
create policy "Users can update their own notes"
    on public.notes
    for update
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own notes" on public.notes;
create policy "Users can delete their own notes"
    on public.notes
    for delete
    to authenticated
    using ((select auth.uid()) = user_id);
