create or replace function public.cancel_live_lesson_session(p_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_session public.live_lesson_sessions%rowtype;
begin
  if auth.uid() is null then
    raise exception 'You must sign in';
  end if;

  select * into v_session
  from public.live_lesson_sessions
  where id = p_session_id
  for update;

  if not found
     or (v_session.teacher_id <> auth.uid() and not public.is_skillup_admin()) then
    raise exception 'Lesson not found';
  end if;

  if v_session.status <> 'scheduled' or v_session.scheduled_start <= now() then
    raise exception 'Only an unbooked future lesson can be cancelled here';
  end if;

  if exists (
    select 1 from public.live_lesson_bookings b
    where b.session_id = p_session_id
      and b.status in ('awaiting_payment', 'confirmed')
  ) then
    raise exception 'This lesson has a booking. Cancel the booking instead so payment/refund rules are applied';
  end if;

  update public.live_lesson_sessions
  set status = 'cancelled', updated_at = now()
  where id = p_session_id;

  return true;
end;
$$;

revoke all on function public.cancel_live_lesson_session(uuid) from public, anon, authenticated;
grant execute on function public.cancel_live_lesson_session(uuid) to authenticated;