-- CardioPulse Shared Cloud Backend Schema (Android + Web)
-- Auth: Email & Password via Supabase Auth
-- Security: Strict Postgres Row Level Security (RLS) on all exposed tables & storage
-- Admin bootstrap: sajidislam1677@gmail.com automatically receives role = 'admin' on signup

-- ============================================================ 1. Shared triggers
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ============================================================ 2. User profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null default 'Clinician',
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy profiles_select_own on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

create policy profiles_update_own on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row
  execute function public.touch_updated_at();

-- Prevent clients from escalating their own role via UPDATE
create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.role is distinct from new.role and (select auth.uid()) is not null then
    raise exception 'Role changes are restricted to database administrators.';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_prevent_role_escalation on public.profiles;
create trigger profiles_prevent_role_escalation
  before update on public.profiles
  for each row
  execute function public.prevent_profile_role_escalation();

-- Auto-create profile on signup; bootstrap primary admin account
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(coalesce(new.email, ''));
  v_display_name text := coalesce(
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), ''),
    nullif(split_part(v_email, '@', 1), ''),
    'Clinician'
  );
  v_role text := case
    when v_email = 'sajidislam1677@gmail.com' then 'admin'
    else 'user'
  end;
begin
  insert into public.profiles (id, email, display_name, role)
  values (new.id, coalesce(new.email, ''), left(v_display_name, 40), v_role)
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.prevent_profile_role_escalation() from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- Backfill profile row if the auth user already existed before this migration
insert into public.profiles (id, email, display_name, role)
select
  u.id,
  coalesce(u.email, ''),
  left(
    coalesce(
      nullif(trim(coalesce(u.raw_user_meta_data ->> 'display_name', '')), ''),
      nullif(split_part(lower(coalesce(u.email, '')), '@', 1), ''),
      'Clinician'
    ),
    40
  ),
  case
    when lower(coalesce(u.email, '')) = 'sajidislam1677@gmail.com' then 'admin'
    else 'user'
  end
from auth.users u
on conflict (id) do nothing;

-- ============================================================ 3. User progress sync
create table if not exists public.user_progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_progress enable row level security;

create policy user_progress_select_own on public.user_progress
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy user_progress_insert_own on public.user_progress
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy user_progress_update_own on public.user_progress
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy user_progress_delete_own on public.user_progress
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

drop trigger if exists user_progress_touch_updated_at on public.user_progress;
create trigger user_progress_touch_updated_at
  before update on public.user_progress
  for each row
  execute function public.touch_updated_at();

-- ============================================================ 4. Cloud clinical cases
create table if not exists public.cloud_cases (
  id text primary key,
  title text not null,
  specialty text not null,
  difficulty text not null,
  status text not null default 'draft' check (status in ('draft', 'published')),
  case_data jsonb not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists cloud_cases_status_updated_idx
  on public.cloud_cases (status, updated_at desc);

create index if not exists cloud_cases_created_by_idx
  on public.cloud_cases (created_by);

alter table public.cloud_cases enable row level security;

create policy cloud_cases_select_anon on public.cloud_cases
  for select
  to anon
  using (status = 'published');

create policy cloud_cases_select_authenticated on public.cloud_cases
  for select
  to authenticated
  using (
    status = 'published'
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

create policy cloud_cases_insert_admin on public.cloud_cases
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

create policy cloud_cases_update_admin on public.cloud_cases
  for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

create policy cloud_cases_delete_admin on public.cloud_cases
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop trigger if exists cloud_cases_touch_updated_at on public.cloud_cases;
create trigger cloud_cases_touch_updated_at
  before update on public.cloud_cases
  for each row
  execute function public.touch_updated_at();

-- ============================================================ 5. Storage bucket (clinical-images)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'clinical-images',
  'clinical-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Public bucket URLs are readable natively without a SELECT policy on storage.objects.
-- Restrict listing, upload, upsert, and delete strictly to admin accounts.
drop policy if exists clinical_images_admin_select on storage.objects;
create policy clinical_images_admin_select on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'clinical-images'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists clinical_images_admin_insert on storage.objects;
create policy clinical_images_admin_insert on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'clinical-images'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists clinical_images_admin_update on storage.objects;
create policy clinical_images_admin_update on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'clinical-images'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  )
  with check (
    bucket_id = 'clinical-images'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists clinical_images_admin_delete on storage.objects;
create policy clinical_images_admin_delete on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'clinical-images'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

-- ============================================================ 6. Explicit Data API grants
grant usage on schema public to anon, authenticated;
grant select, update (display_name) on public.profiles to authenticated;
grant select, insert, update, delete on public.user_progress to authenticated;
grant select on public.cloud_cases to anon;
grant select, insert, update, delete on public.cloud_cases to authenticated;
