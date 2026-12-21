-- SKILLUP one-to-one live lessons and Agora RTC foundation.
-- Additive only: preserves all existing SKILLUP tables and workflows.

create table if not exists public.live_lesson_sessions (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  session_type text not null default 'one_to_one'
    check (session_type in ('one_to_one', 'group_class', 'workshop')),
  title text not null check (char_length(trim(title)) between 4 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  scheduled_start timestamptz not null,
  duration_minutes integer not null default 30 check (duration_minutes between 15 and 180),
  price_cents integer not null default 0 check (price_cents between 0 and 10000000),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'scheduled'
    check (status in ('scheduled', 'booked', 'in_progress', 'completed', 'cancelled')),
  max_students smallint not null default 1 check (max_students between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (session_type <> 'one_to_one' or max_students = 1)
);

create index if not exists live_lesson_sessions_teacher_start_idx
  on public.live_lesson_sessions(teacher_id, scheduled_start desc);
create index if not exists live_lesson_sessions_discovery_idx
  on public.live_lesson_sessions(status, scheduled_start)
  where status = 'scheduled';

create table if not exists public.live_lesson_bookings (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.live_lesson_sessions(id) on delete restrict,
  teacher_id uuid not null references auth.users(id) on delete restrict,
  learner_id uuid not null references auth.users(id) on delete restrict,
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment', 'confirmed', 'cancelled', 'completed', 'no_show')),
  payment_status text not null default 'pending'
    check (payment_status in ('not_required', 'pending', 'paid', 'cancelled', 'refund_requested', 'refunded')),
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  payment_reference text check (payment_reference is null or char_length(payment_reference) <= 200),
  payment_verified_by uuid references auth.users(id) on delete set null,
  payment_verified_at timestamptz,
  refund_reference text check (refund_reference is null or char_length(refund_reference) <= 200),
  refund_verified_by uuid references auth.users(id) on delete set null,
  refund_verified_at timestamptz,
  cancelled_by uuid references auth.users(id) on delete set null,
  cancellation_reason text check (cancellation_reason is null or char_length(cancellation_reason) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, learner_id),
  check (
    (amount_cents = 0 and payment_status = 'not_required')
    or
    (amount_cents > 0 and payment_status <> 'not_required')
  )
);

create index if not exists live_lesson_bookings_learner_created_idx
  on public.live_lesson_bookings(learner_id, created_at desc);
create index if not exists live_lesson_bookings_teacher_created_idx
  on public.live_lesson_bookings(teacher_id, created_at desc);
create index if not exists live_lesson_bookings_status_idx
  on public.live_lesson_bookings(status, payment_status, created_at desc);

-- Live lessons have their own commission setting. NULL means the founder/admin
-- has not approved a live-session commission yet. It is never inferred from courses.
create table if not exists public.live_lesson_settings (
  id boolean primary key default true check (id = true),
  platform_commission_bps integer
    check (platform_commission_bps is null or platform_commission_bps between 0 and 10000),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.live_lesson_settings (id, platform_commission_bps)
values (true, null)
on conflict (id) do nothing;

-- Extend the existing wallet ledger so verified live-session sales and refunds
-- appear in the same teacher wallet without changing course-sale accounting.
alter table public.wallet_ledger
  add column if not exists live_lesson_booking_id uuid
    references public.live_lesson_bookings(id) on delete restrict;

alter table public.wallet_ledger
  drop constraint if exists wallet_ledger_entry_type_check;

alter table public.wallet_ledger
  add constraint wallet_ledger_entry_type_check
  check (entry_type in (
    'course_sale_credit',
    'live_lesson_sale_credit',
    'withdrawal_debit',
    'refund_reversal'
  ));

create unique index if not exists wallet_ledger_live_lesson_entry_idx
  on public.wallet_ledger(live_lesson_booking_id, account_type, entry_type)
  where live_lesson_booking_id is not null;

alter table public.live_lesson_sessions enable row level security;
alter table public.live_lesson_bookings enable row level security;
alter table public.live_lesson_settings enable row level security;

revoke all on public.live_lesson_sessions, public.live_lesson_bookings, public.live_lesson_settings
  from public, anon, authenticated;

grant select, insert, update, delete on public.live_lesson_sessions to authenticated;
grant select on public.live_lesson_bookings to authenticated;
grant select on public.live_lesson_settings to authenticated;

drop policy if exists "Members read available lessons and participants read own" on public.live_lesson_sessions;
create policy "Members read available lessons and participants read own"
  on public.live_lesson_sessions for select to authenticated
  using (
    status = 'scheduled'
    or teacher_id = (select auth.uid())
    or public.is_skillup_admin()
    or exists (
      select 1
      from public.live_lesson_bookings b
      where b.session_id = live_lesson_sessions.id
        and b.learner_id = (select auth.uid())
    )
  );

drop policy if exists "Approved teachers create one-to-one lessons" on public.live_lesson_sessions;
create policy "Approved teachers create one-to-one lessons"
  on public.live_lesson_sessions for insert to authenticated
  with check (
    teacher_id = (select auth.uid())
    and session_type = 'one_to_one'
    and max_students = 1
    and status = 'scheduled'
    and scheduled_start > now()
    and exists (
      select 1 from public.teacher_applications ta
      where ta.user_id = (select auth.uid()) and ta.status = 'approved'
    )
  );

drop policy if exists "Teachers edit their unbooked lessons" on public.live_lesson_sessions;
create policy "Teachers edit their unbooked lessons"
  on public.live_lesson_sessions for update to authenticated
  using (
    teacher_id = (select auth.uid())
    and status = 'scheduled'
    and scheduled_start > now()
  )
  with check (
    teacher_id = (select auth.uid())
    and session_type = 'one_to_one'
    and max_students = 1
    and status = 'scheduled'
    and scheduled_start > now()
  );

drop policy if exists "Teachers delete their unbooked lessons" on public.live_lesson_sessions;
create policy "Teachers delete their unbooked lessons"
  on public.live_lesson_sessions for delete to authenticated
  using (
    teacher_id = (select auth.uid())
    and status = 'scheduled'
    and scheduled_start > now()
  );

drop policy if exists "Admins manage live lesson sessions" on public.live_lesson_sessions;
create policy "Admins manage live lesson sessions"
  on public.live_lesson_sessions for all to authenticated
  using (public.is_skillup_admin())
  with check (public.is_skillup_admin());

drop policy if exists "Participants and admins read live lesson bookings" on public.live_lesson_bookings;
create policy "Participants and admins read live lesson bookings"
  on public.live_lesson_bookings for select to authenticated
  using (
    learner_id = (select auth.uid())
    or teacher_id = (select auth.uid())
    or public.is_skillup_admin()
  );

drop policy if exists "Admins read live lesson settings" on public.live_lesson_settings;
create policy "Admins read live lesson settings"
  on public.live_lesson_settings for select to authenticated
  using (public.is_skillup_admin());

-- Prevent a teacher from scheduling overlapping sessions.
create or replace function public.check_live_lesson_schedule_conflict()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if new.status in ('scheduled', 'booked', 'in_progress') then
    if exists (
      select 1
      from public.live_lesson_sessions s
      where s.teacher_id = new.teacher_id
        and s.id is distinct from new.id
        and s.status in ('scheduled', 'booked', 'in_progress')
        and s.scheduled_start < new.scheduled_start + make_interval(mins => new.duration_minutes)
        and s.scheduled_start + make_interval(mins => s.duration_minutes) > new.scheduled_start
    ) then
      raise exception 'This time overlaps another live lesson on your schedule';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.check_live_lesson_schedule_conflict() from public, anon, authenticated;

drop trigger if exists trg_check_live_lesson_schedule_conflict on public.live_lesson_sessions;
create trigger trg_check_live_lesson_schedule_conflict
  before insert or update of teacher_id, scheduled_start, duration_minutes, status
  on public.live_lesson_sessions
  for each row execute function public.check_live_lesson_schedule_conflict();

-- Atomic booking prevents two learners from taking the same one-to-one slot.
create or replace function public.book_live_lesson(p_session_id uuid)
returns public.live_lesson_bookings
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.live_lesson_sessions%rowtype;
  v_booking public.live_lesson_bookings%rowtype;
begin
  if v_user_id is null then
    raise exception 'You must sign in to book a lesson';
  end if;

  select * into v_session
  from public.live_lesson_sessions
  where id = p_session_id
  for update;

  if not found then
    raise exception 'This lesson is no longer available';
  end if;

  if v_session.session_type <> 'one_to_one' or v_session.max_students <> 1 then
    raise exception 'This booking flow currently supports one-to-one lessons';
  end if;

  if v_session.status <> 'scheduled' or v_session.scheduled_start <= now() then
    raise exception 'This lesson is no longer available for booking';
  end if;

  if v_session.teacher_id = v_user_id then
    raise exception 'You cannot book your own lesson';
  end if;

  if not exists (
    select 1 from public.teacher_applications ta
    where ta.user_id = v_session.teacher_id and ta.status = 'approved'
  ) then
    raise exception 'This teacher is not currently approved';
  end if;

  if exists (
    select 1
    from public.live_lesson_bookings b
    join public.live_lesson_sessions s on s.id = b.session_id
    where b.learner_id = v_user_id
      and b.status in ('awaiting_payment', 'confirmed')
      and s.scheduled_start < v_session.scheduled_start + make_interval(mins => v_session.duration_minutes)
      and s.scheduled_start + make_interval(mins => s.duration_minutes) > v_session.scheduled_start
  ) then
    raise exception 'You already have another lesson booked at this time';
  end if;

  insert into public.live_lesson_bookings (
    session_id, teacher_id, learner_id, status, payment_status,
    amount_cents, currency
  ) values (
    v_session.id, v_session.teacher_id, v_user_id,
    case when v_session.price_cents = 0 then 'confirmed' else 'awaiting_payment' end,
    case when v_session.price_cents = 0 then 'not_required' else 'pending' end,
    v_session.price_cents, v_session.currency
  )
  returning * into v_booking;

  update public.live_lesson_sessions
  set status = 'booked', updated_at = now()
  where id = v_session.id;

  return v_booking;
end;
$$;

-- Learners submit an external payment reference; only an admin can confirm it.
create or replace function public.submit_live_lesson_payment_reference(
  p_booking_id uuid,
  p_payment_reference text
)
returns public.live_lesson_bookings
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_booking public.live_lesson_bookings%rowtype;
begin
  if v_user_id is null then
    raise exception 'You must sign in';
  end if;
  if p_payment_reference is null or char_length(trim(p_payment_reference)) < 3
     or char_length(trim(p_payment_reference)) > 200 then
    raise exception 'Enter a valid payment reference';
  end if;

  select * into v_booking
  from public.live_lesson_bookings
  where id = p_booking_id
  for update;

  if not found or v_booking.learner_id <> v_user_id then
    raise exception 'Booking not found';
  end if;
  if v_booking.status <> 'awaiting_payment' or v_booking.payment_status <> 'pending' then
    raise exception 'This booking is not awaiting payment';
  end if;

  update public.live_lesson_bookings
  set payment_reference = trim(p_payment_reference), updated_at = now()
  where id = p_booking_id
  returning * into v_booking;

  return v_booking;
end;
$$;

-- The live-session split is independent of the 80/20 course split.
create or replace function public.admin_set_live_lesson_commission(p_platform_commission_bps integer)
returns public.live_lesson_settings
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_settings public.live_lesson_settings%rowtype;
begin
  if auth.uid() is null or not public.is_skillup_admin() then
    raise exception 'Administrator permission required';
  end if;
  if p_platform_commission_bps is not null
     and (p_platform_commission_bps < 0 or p_platform_commission_bps > 10000) then
    raise exception 'Commission must be between 0 and 100 percent';
  end if;

  update public.live_lesson_settings
  set platform_commission_bps = p_platform_commission_bps,
      updated_by = auth.uid(),
      updated_at = now()
  where id = true
  returning * into v_settings;

  return v_settings;
end;
$$;

-- Only a verified external payment plus an approved, separately configured live
-- commission may confirm a paid live lesson and post its wallet split.
create or replace function public.admin_confirm_live_lesson_payment(p_booking_id uuid)
returns public.live_lesson_bookings
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_booking public.live_lesson_bookings%rowtype;
  v_commission_bps integer;
  v_teacher_share bigint;
  v_platform_share bigint;
begin
  if auth.uid() is null or not public.is_skillup_admin() then
    raise exception 'Administrator permission required';
  end if;

  select * into v_booking
  from public.live_lesson_bookings
  where id = p_booking_id
  for update;

  if not found or v_booking.status <> 'awaiting_payment'
     or v_booking.payment_status <> 'pending'
     or v_booking.payment_reference is null then
    raise exception 'A submitted payment reference is required before confirmation';
  end if;

  select platform_commission_bps into v_commission_bps
  from public.live_lesson_settings where id = true;

  if v_commission_bps is null then
    raise exception 'Configure and approve the live-session commission before confirming paid lessons';
  end if;

  v_teacher_share := floor(v_booking.amount_cents * (10000 - v_commission_bps)::numeric / 10000)::bigint;
  v_platform_share := v_booking.amount_cents - v_teacher_share;

  update public.live_lesson_bookings
  set status = 'confirmed',
      payment_status = 'paid',
      payment_verified_by = auth.uid(),
      payment_verified_at = now(),
      updated_at = now()
  where id = p_booking_id
  returning * into v_booking;

  if v_teacher_share > 0 then
    insert into public.wallet_ledger (
      user_id, account_type, entry_type, amount_cents, currency,
      live_lesson_booking_id, description
    ) values (
      v_booking.teacher_id, 'teacher', 'live_lesson_sale_credit',
      v_teacher_share, v_booking.currency, v_booking.id,
      'Verified live lesson payment — teacher earnings'
    )
    on conflict do nothing;
  end if;

  if v_platform_share > 0 then
    insert into public.wallet_ledger (
      user_id, account_type, entry_type, amount_cents, currency,
      live_lesson_booking_id, description
    ) values (
      null, 'platform', 'live_lesson_sale_credit',
      v_platform_share, v_booking.currency, v_booking.id,
      'Verified live lesson payment — SKILLUP commission'
    )
    on conflict do nothing;
  end if;

  return v_booking;
end;
$$;

-- Participants can cancel. Paid bookings enter refund_requested and remain
-- unavailable until an administrator records the actual external refund.
create or replace function public.cancel_live_lesson_booking(
  p_booking_id uuid,
  p_reason text default null
)
returns public.live_lesson_bookings
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_booking public.live_lesson_bookings%rowtype;
begin
  if v_user_id is null then
    raise exception 'You must sign in';
  end if;
  if p_reason is not null and char_length(p_reason) > 500 then
    raise exception 'Cancellation reason is too long';
  end if;

  select * into v_booking
  from public.live_lesson_bookings
  where id = p_booking_id
  for update;

  if not found
     or (v_booking.learner_id <> v_user_id and v_booking.teacher_id <> v_user_id
         and not public.is_skillup_admin()) then
    raise exception 'Booking not found';
  end if;
  if v_booking.status not in ('awaiting_payment', 'confirmed') then
    raise exception 'This booking can no longer be cancelled';
  end if;

  update public.live_lesson_bookings
  set status = 'cancelled',
      payment_status = case
        when payment_status = 'paid' then 'refund_requested'
        when payment_status = 'pending' then 'cancelled'
        else payment_status
      end,
      cancelled_by = v_user_id,
      cancellation_reason = nullif(trim(p_reason), ''),
      updated_at = now()
  where id = p_booking_id
  returning * into v_booking;

  if v_booking.payment_status <> 'refund_requested' then
    update public.live_lesson_sessions
    set status = case when scheduled_start > now() then 'scheduled' else 'cancelled' end,
        updated_at = now()
    where id = v_booking.session_id;
  end if;

  return v_booking;
end;
$$;

-- An administrator records the real-world refund reference only after the
-- external refund has actually been issued. Wallet entries are reversed once.
create or replace function public.admin_resolve_live_lesson_refund(
  p_booking_id uuid,
  p_refund_reference text
)
returns public.live_lesson_bookings
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_booking public.live_lesson_bookings%rowtype;
begin
  if auth.uid() is null or not public.is_skillup_admin() then
    raise exception 'Administrator permission required';
  end if;
  if p_refund_reference is null or char_length(trim(p_refund_reference)) < 3
     or char_length(trim(p_refund_reference)) > 200 then
    raise exception 'Enter the reference for the completed external refund';
  end if;

  select * into v_booking
  from public.live_lesson_bookings
  where id = p_booking_id
  for update;

  if not found or v_booking.payment_status <> 'refund_requested' then
    raise exception 'This booking is not awaiting a refund';
  end if;

  insert into public.wallet_ledger (
    user_id, account_type, entry_type, amount_cents, currency,
    live_lesson_booking_id, description
  )
  select
    w.user_id, w.account_type, 'refund_reversal',
    -w.amount_cents, w.currency, v_booking.id,
    'Verified live lesson refund — wallet reversal'
  from public.wallet_ledger w
  where w.live_lesson_booking_id = v_booking.id
    and w.entry_type = 'live_lesson_sale_credit'
    and w.amount_cents <> 0
  on conflict do nothing;

  update public.live_lesson_bookings
  set payment_status = 'refunded',
      refund_reference = trim(p_refund_reference),
      refund_verified_by = auth.uid(),
      refund_verified_at = now(),
      updated_at = now()
  where id = p_booking_id
  returning * into v_booking;

  update public.live_lesson_sessions
  set status = case when scheduled_start > now() then 'scheduled' else 'cancelled' end,
      updated_at = now()
  where id = v_booking.session_id;

  return v_booking;
end;
$$;

-- Called only by the authenticated participant's token request. It returns no
-- certificate or token material; it verifies booking, payment and teacher status.
create or replace function public.get_live_lesson_rtc_context(p_booking_id uuid)
returns table (
  booking_id uuid,
  channel_name text,
  user_account text,
  scheduled_start timestamptz,
  duration_minutes integer
)
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_booking public.live_lesson_bookings%rowtype;
  v_session public.live_lesson_sessions%rowtype;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'You must sign in before joining a live lesson';
  end if;

  select * into v_booking
  from public.live_lesson_bookings
  where id = p_booking_id;

  if not found or (v_booking.teacher_id <> v_user_id and v_booking.learner_id <> v_user_id) then
    raise exception 'You are not a participant in this lesson';
  end if;

  if v_booking.status <> 'confirmed'
     or v_booking.payment_status not in ('not_required', 'paid') then
    raise exception 'This lesson is not confirmed for joining';
  end if;

  select * into v_session
  from public.live_lesson_sessions
  where id = v_booking.session_id;

  if not found or v_session.status not in ('booked', 'in_progress') then
    raise exception 'This lesson is not available for joining';
  end if;

  if not exists (
    select 1 from public.teacher_applications ta
    where ta.user_id = v_booking.teacher_id and ta.status = 'approved'
  ) then
    raise exception 'The teacher is no longer approved';
  end if;

  if now() < v_session.scheduled_start - interval '15 minutes'
     or now() > v_session.scheduled_start
       + make_interval(mins => v_session.duration_minutes)
       + interval '60 minutes' then
    raise exception 'The live lesson is outside its joining window';
  end if;

  update public.live_lesson_sessions
  set status = 'in_progress', updated_at = now()
  where id = v_session.id and status = 'booked';

  return query
  select
    v_booking.id,
    'skl_' || replace(v_booking.id::text, '-', ''),
    v_user_id::text,
    v_session.scheduled_start,
    v_session.duration_minutes;
end;
$$;

create or replace function public.complete_live_lesson(p_booking_id uuid)
returns public.live_lesson_bookings
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_booking public.live_lesson_bookings%rowtype;
begin
  if auth.uid() is null then
    raise exception 'You must sign in';
  end if;

  select * into v_booking
  from public.live_lesson_bookings
  where id = p_booking_id
  for update;

  if not found or v_booking.teacher_id <> auth.uid() then
    raise exception 'Only the assigned teacher can complete this lesson';
  end if;
  if v_booking.status <> 'confirmed' then
    raise exception 'Only a confirmed live lesson can be completed';
  end if;

  update public.live_lesson_bookings
  set status = 'completed', updated_at = now()
  where id = p_booking_id
  returning * into v_booking;

  update public.live_lesson_sessions
  set status = 'completed', updated_at = now()
  where id = v_booking.session_id;

  return v_booking;
end;
$$;

-- RPCs are authenticated-only and each checks the caller inside the function.
revoke all on function public.book_live_lesson(uuid) from public, anon, authenticated;
revoke all on function public.submit_live_lesson_payment_reference(uuid, text) from public, anon, authenticated;
revoke all on function public.admin_set_live_lesson_commission(integer) from public, anon, authenticated;
revoke all on function public.admin_confirm_live_lesson_payment(uuid) from public, anon, authenticated;
revoke all on function public.cancel_live_lesson_booking(uuid, text) from public, anon, authenticated;
revoke all on function public.admin_resolve_live_lesson_refund(uuid, text) from public, anon, authenticated;
revoke all on function public.get_live_lesson_rtc_context(uuid) from public, anon, authenticated;
revoke all on function public.complete_live_lesson(uuid) from public, anon, authenticated;

grant execute on function public.book_live_lesson(uuid) to authenticated;
grant execute on function public.submit_live_lesson_payment_reference(uuid, text) to authenticated;
grant execute on function public.admin_set_live_lesson_commission(integer) to authenticated;
grant execute on function public.admin_confirm_live_lesson_payment(uuid) to authenticated;
grant execute on function public.cancel_live_lesson_booking(uuid, text) to authenticated;
grant execute on function public.admin_resolve_live_lesson_refund(uuid, text) to authenticated;
grant execute on function public.get_live_lesson_rtc_context(uuid) to authenticated;
grant execute on function public.complete_live_lesson(uuid) to authenticated;
