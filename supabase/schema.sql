-- Thri-Fi database schema for Supabase.
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to run again: it only creates what is missing and replaces policies.
--
-- Record ids are text (for example "item-<uuid>") because they are created
-- in the browser, also while offline. Every primary key includes user_id, so
-- two accounts can never clash.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.items (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  name text not null default 'Untitled piece',
  category text,
  fabric text,
  colors text[] not null default '{}',
  seasons text[] not null default '{}',
  activities text[] not null default '{}',
  brand text,
  size_label text,
  year_acquired integer,
  source text,
  condition text,
  fit_feedback text,
  fit_status text,
  usage_level text,
  last_asked_at date,
  snoozed_until timestamptz,
  note text,
  import_state text,
  status text not null default 'active',
  left_reason text,
  left_destination text,
  left_note text,
  left_on date,
  created_at timestamptz not null default now(),
  photo_path text,
  label_photo_path text,
  worn_on date[] not null default '{}',
  last_worn_on date,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.fits (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  name text,
  item_ids text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.check_ins (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  item_id text,
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  show_overview boolean not null default true,
  frequency text not null default 'weekly',
  import_intro_dismissed boolean not null default false,
  love_dismissed jsonb not null default '{"itemIds": [], "checkInIds": []}',
  updated_at timestamptz not null default now()
);

-- Added for the tester welcome screen (December 2026).
alter table public.user_settings add column if not exists welcome_seen boolean not null default false;

-- Tester feedback. Testers can only add feedback; reading it happens in the
-- Supabase dashboard (Table Editor -> feedback), which bypasses RLS.
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'other' check (kind in ('bug', 'confusing', 'idea', 'other')),
  message text not null check (char_length(message) between 1 and 2000),
  view text,
  user_agent text,
  screen_size text,
  app_version text,
  created_at timestamptz not null default now()
);

alter table public.feedback enable row level security;
drop policy if exists "Testers can send feedback" on public.feedback;
create policy "Testers can send feedback" on public.feedback
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- Keep updated_at current on every change.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['items', 'fits', 'check_ins', 'user_settings'] loop
    execute format('drop trigger if exists touch_updated_at on public.%I', table_name);
    execute format(
      'create trigger touch_updated_at before update on public.%I for each row execute function public.touch_updated_at()',
      table_name
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row-level security: everyone can only see and change their own rows.
-- ---------------------------------------------------------------------------

do $$
declare
  table_name text;
begin
  foreach table_name in array array['items', 'fits', 'check_ins', 'user_settings'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('drop policy if exists "Owner can read" on public.%I', table_name);
    execute format('drop policy if exists "Owner can insert" on public.%I', table_name);
    execute format('drop policy if exists "Owner can update" on public.%I', table_name);
    execute format('drop policy if exists "Owner can delete" on public.%I', table_name);
    execute format(
      'create policy "Owner can read" on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
      table_name
    );
    execute format(
      'create policy "Owner can insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)',
      table_name
    );
    execute format(
      'create policy "Owner can update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      table_name
    );
    execute format(
      'create policy "Owner can delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)',
      table_name
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Photo storage: a private bucket, one folder per user ("<user id>/...").
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('garment-photos', 'garment-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "Owner can read photos" on storage.objects;
drop policy if exists "Owner can upload photos" on storage.objects;
drop policy if exists "Owner can update photos" on storage.objects;
drop policy if exists "Owner can delete photos" on storage.objects;

create policy "Owner can read photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'garment-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Owner can upload photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'garment-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Owner can update photos" on storage.objects
  for update to authenticated
  using (bucket_id = 'garment-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Owner can delete photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'garment-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Account deletion. The app removes the user's photos first, then calls this.
-- Deleting the auth user cascades to all rows above.
-- ---------------------------------------------------------------------------

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
