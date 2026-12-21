-- SKILLUP core schema. Apply with Supabase SQL Editor or Supabase CLI.
create extension if not exists pgcrypto;

create type public.teacher_status as enum ('pending','approved','rejected');
create type public.video_status as enum ('processing','published','rejected','removed');
create type public.course_status as enum ('draft','pending_review','published','rejected','archived');
create type public.withdrawal_status as enum ('requested','under_review','approved','paid','rejected','cancelled');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  avatar_url text,
  bio text not null default '',
  country text,
  role text not null default 'learner' check (role in ('learner','teacher','admin')),
  teacher_status public.teacher_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.teacher_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  expertise text not null,
  experience text not null default '',
  portfolio_url text,
  status public.teacher_status not null default 'pending',
  review_note text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  caption text not null,
  category text not null,
  storage_path text not null,
  thumbnail_path text,
  duration_seconds integer check (duration_seconds is null or duration_seconds > 0),
  status public.video_status not null default 'processing',
  created_at timestamptz not null default now()
);
create table public.video_likes (
  video_id uuid not null references public.videos(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(video_id,user_id)
);
create table public.video_comments (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.videos(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create table public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followed_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(follower_id,followed_id),
  check (follower_id <> followed_id)
);
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id),
  title text not null,
  description text not null default '',
  category text not null,
  price_minor integer not null check (price_minor >= 0),
  currency text not null default 'USD',
  status public.course_status not null default 'draft',
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.course_lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  description text not null default '',
  video_storage_path text,
  position integer not null default 0,
  is_preview boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id),
  student_id uuid not null references public.profiles(id),
  payment_reference text unique,
  amount_minor integer not null check (amount_minor >= 0),
  currency text not null,
  status text not null default 'pending' check (status in ('pending','paid','refunded','cancelled')),
  created_at timestamptz not null default now(),
  unique(course_id,student_id)
);
-- Immutable accounting entries. Only trusted server-side functions may insert these.
create table public.wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  enrollment_id uuid references public.enrollments(id),
  entry_type text not null check (entry_type in ('teacher_earning','platform_fee','withdrawal_hold','withdrawal_release','refund','adjustment')),
  amount_minor bigint not null check (amount_minor <> 0),
  currency text not null,
  description text not null,
  created_at timestamptz not null default now()
);
create table public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id),
  amount_minor bigint not null check (amount_minor > 0),
  currency text not null,
  payout_method text not null,
  payout_details_encrypted text,
  status public.withdrawal_status not null default 'requested',
  reviewed_by uuid references public.profiles(id),
  review_note text,
  provider_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.profiles(id),
  action text not null,
  target_table text not null,
  target_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index videos_feed_idx on public.videos(status,created_at desc);
create index courses_catalog_idx on public.courses(status,created_at desc);
create index comments_video_idx on public.video_comments(video_id,created_at);
create index ledger_user_idx on public.wallet_ledger(user_id,created_at desc);

-- New user profile is created automatically. Role is always learner; admin is assigned manually by trusted operator.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id,display_name)
  values(new.id, coalesce(new.raw_user_meta_data->>'display_name',''));
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.teacher_applications enable row level security;
alter table public.videos enable row level security;
alter table public.video_likes enable row level security;
alter table public.video_comments enable row level security;
alter table public.follows enable row level security;
alter table public.courses enable row level security;
alter table public.course_lessons enable row level security;
alter table public.enrollments enable row level security;
alter table public.wallet_ledger enable row level security;
alter table public.withdrawal_requests enable row level security;
alter table public.admin_audit_log enable row level security;

-- Public profile basics; users can update only their own profile (role/status are not client-updatable).
create policy "profiles are readable" on public.profiles for select using (true);
create policy "users update own profile" on public.profiles for update using (auth.uid()=id) with check (auth.uid()=id and role='learner' and teacher_status in ('pending','rejected'));

create policy "users read own teacher applications" on public.teacher_applications for select using (auth.uid()=user_id);
create policy "users submit teacher applications" on public.teacher_applications for insert with check (auth.uid()=user_id);
create policy "published videos public" on public.videos for select using (status='published' or auth.uid()=user_id);
create policy "users create own videos" on public.videos for insert with check (auth.uid()=user_id);
create policy "owners delete own videos" on public.videos for delete using (auth.uid()=user_id);
create policy "likes public read" on public.video_likes for select using (true);
create policy "users manage own likes" on public.video_likes for all using (auth.uid()=user_id) with check (auth.uid()=user_id);
create policy "comments public read" on public.video_comments for select using (true);
create policy "users comment as self" on public.video_comments for insert with check (auth.uid()=user_id);
create policy "users delete own comments" on public.video_comments for delete using (auth.uid()=user_id);
create policy "follows public read" on public.follows for select using (true);
create policy "users manage own follows" on public.follows for all using (auth.uid()=follower_id) with check (auth.uid()=follower_id);
create policy "published courses public" on public.courses for select using (status='published' or auth.uid()=teacher_id);
create policy "approved teachers create courses" on public.courses for insert with check (auth.uid()=teacher_id and exists(select 1 from public.profiles p where p.id=auth.uid() and p.teacher_status='approved'));
create policy "teachers update own drafts" on public.courses for update using (auth.uid()=teacher_id and status in ('draft','rejected')) with check (auth.uid()=teacher_id and status in ('draft','pending_review'));
create policy "lessons visible for published courses" on public.course_lessons for select using (exists(select 1 from public.courses c where c.id=course_id and c.status='published'));
create policy "enrollment owner reads" on public.enrollments for select using (auth.uid()=student_id);
create policy "teacher reads own ledger" on public.wallet_ledger for select using (auth.uid()=user_id);
create policy "teacher reads own withdrawals" on public.withdrawal_requests for select using (auth.uid()=teacher_id);
create policy "teacher requests withdrawal" on public.withdrawal_requests for insert with check (auth.uid()=teacher_id and status='requested');
create policy "audit log admin only" on public.admin_audit_log for select using (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin'));

-- Intentionally no client policies for payment status, wallet ledger writes, course moderation,
-- teacher approval, withdrawal approval, or admin audit inserts. Implement these in trusted Edge Functions.

-- Private video bucket. Videos are served with short-lived signed URLs by the app.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('skillup-videos','skillup-videos',false,209715200,
  array['video/mp4','video/webm','video/quicktime'])
on conflict (id) do nothing;

create policy "authenticated users upload own video folder"
on storage.objects for insert to authenticated
with check (bucket_id='skillup-videos' and (storage.foldername(name))[1]=auth.uid()::text);

create policy "users read own uploaded video files"
on storage.objects for select to authenticated
using (bucket_id='skillup-videos' and (storage.foldername(name))[1]=auth.uid()::text);

create policy "users delete own uploaded video files"
on storage.objects for delete to authenticated
using (bucket_id='skillup-videos' and (storage.foldername(name))[1]=auth.uid()::text);

-- Publicly viewable published video records, but storage remains private.
