-- Add editable learner profiles and private teacher applications.
-- This migration is additive and intentionally preserves the existing live videos/social tables.

alter table public.profiles
  add column if not exists bio text not null default '',
  add column if not exists country text not null default '';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_bio_length_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_bio_length_check
      check (char_length(bio) <= 500);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_country_length_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_country_length_check
      check (char_length(country) <= 100);
  end if;
end $$;

create table if not exists public.teacher_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  expertise text not null check (char_length(trim(expertise)) between 2 and 120),
  experience text not null default '' check (char_length(experience) <= 2000),
  motivation text not null default '' check (char_length(motivation) <= 1500),
  portfolio_url text check (
    portfolio_url is null
    or (char_length(portfolio_url) <= 400 and portfolio_url ~* '^https?://')
  ),
  status text not null default 'pending'
    check (status in ('pending','approved','rejected')),
  review_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists teacher_applications_user_created_idx
  on public.teacher_applications(user_id, created_at desc);

create unique index if not exists teacher_applications_one_pending_per_user_idx
  on public.teacher_applications(user_id)
  where status = 'pending';

alter table public.teacher_applications enable row level security;

revoke all on table public.teacher_applications from public, anon, authenticated;
grant select, insert on table public.teacher_applications to authenticated;

drop policy if exists "Users can read own teacher applications" on public.teacher_applications;
create policy "Users can read own teacher applications"
  on public.teacher_applications for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can submit own teacher applications" on public.teacher_applications;
create policy "Users can submit own teacher applications"
  on public.teacher_applications for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and status = 'pending'
    and review_note is null
    and reviewed_at is null
  );

-- Preserve the existing profile RLS policies, while limiting table privileges.
revoke all on table public.profiles from public, anon, authenticated;
grant select, insert, update on table public.profiles to authenticated;

-- Profile photos are public by URL but can only be uploaded, listed, or removed
-- within the signed-in user's own UUID folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'skillup-avatars',
  'skillup-avatars',
  true,
  5242880,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "SKILLUP avatar public read" on storage.objects;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname='storage' and tablename='objects'
      and policyname='SKILLUP users view own avatar objects'
  ) then
    create policy "SKILLUP users view own avatar objects"
      on storage.objects for select to authenticated
      using (
        bucket_id = 'skillup-avatars'
        and (storage.foldername(name))[1] = (select auth.uid())::text
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname='storage' and tablename='objects'
      and policyname='SKILLUP users upload own avatar'
  ) then
    create policy "SKILLUP users upload own avatar"
      on storage.objects for insert to authenticated
      with check (
        bucket_id = 'skillup-avatars'
        and (storage.foldername(name))[1] = (select auth.uid())::text
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname='storage' and tablename='objects'
      and policyname='SKILLUP users delete own avatar'
  ) then
    create policy "SKILLUP users delete own avatar"
      on storage.objects for delete to authenticated
      using (
        bucket_id = 'skillup-avatars'
        and (storage.foldername(name))[1] = (select auth.uid())::text
      );
  end if;
end $$;
