-- Record actual participant attendance for one-to-one live lessons.
alter table public.live_lesson_bookings
  add column if not exists teacher_joined_at timestamptz,
  add column if not exists learner_joined_at timestamptz,
  add column if not exists teacher_left_at timestamptz,
  add column if not exists learner_left_at timestamptz;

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
  where id = p_booking_id
  for update;

  if not found or (v_booking.teacher_id <> v_user_id and v_booking.learner_id <> v_user_id) then
    raise exception 'You are not a participant in this lesson';
  end if;

  if v_booking.status <> 'confirmed'
     or v_booking.payment_status not in ('not_required', 'paid') then
    raise exception 'This lesson is not confirmed for joining';
  end if;

  select * into v_session
  from public.live_lesson_sessions
  where id = v_booking.session_id
  for update;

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

  if v_user_id = v_booking.teacher_id then
    update public.live_lesson_bookings
    set teacher_joined_at = coalesce(teacher_joined_at, now()),
        teacher_left_at = null,
        updated_at = now()
    where id = v_booking.id;
  else
    update public.live_lesson_bookings
    set learner_joined_at = coalesce(learner_joined_at, now()),
        learner_left_at = null,
        updated_at = now()
    where id = v_booking.id;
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

create or replace function public.leave_live_lesson(p_booking_id uuid)
returns public.live_lesson_bookings
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_booking public.live_lesson_bookings%rowtype;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'You must sign in';
  end if;

  select * into v_booking
  from public.live_lesson_bookings
  where id = p_booking_id
  for update;

  if not found or (v_booking.teacher_id <> v_user_id and v_booking.learner_id <> v_user_id) then
    raise exception 'You are not a participant in this lesson';
  end if;

  if v_booking.status not in ('confirmed', 'completed') then
    raise exception 'This lesson is not active';
  end if;

  if v_user_id = v_booking.teacher_id then
    update public.live_lesson_bookings
    set teacher_left_at = coalesce(teacher_left_at, now()), updated_at = now()
    where id = p_booking_id
    returning * into v_booking;
  else
    update public.live_lesson_bookings
    set learner_left_at = coalesce(learner_left_at, now()), updated_at = now()
    where id = p_booking_id
    returning * into v_booking;
  end if;

  return v_booking;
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
  set status = 'completed',
      teacher_left_at = coalesce(teacher_left_at, now()),
      updated_at = now()
  where id = p_booking_id
  returning * into v_booking;

  update public.live_lesson_sessions
  set status = 'completed', updated_at = now()
  where id = v_booking.session_id;

  return v_booking;
end;
$$;

revoke all on function public.get_live_lesson_rtc_context(uuid) from public, anon, authenticated;
grant execute on function public.get_live_lesson_rtc_context(uuid) to authenticated;
revoke all on function public.leave_live_lesson(uuid) from public, anon, authenticated;
grant execute on function public.leave_live_lesson(uuid) to authenticated;
revoke all on function public.complete_live_lesson(uuid) from public, anon, authenticated;
grant execute on function public.complete_live_lesson(uuid) to authenticated;