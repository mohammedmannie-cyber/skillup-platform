-- Harden certificates and withdrawals: trigger-only privileged operations, no public SECURITY DEFINER RPCs.

drop function if exists public.issue_course_certificate(uuid);
drop function if exists public.request_course_withdrawal(bigint, text, text, text);

create or replace function public.issue_certificate_after_lesson_progress()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_course_id uuid;
  v_total integer;
  v_completed integer;
begin
  if auth.uid() is null or new.learner_id <> auth.uid() then
    raise exception 'Lesson progress must belong to the signed-in learner';
  end if;

  select l.course_id into v_course_id
  from public.course_lessons l
  where l.id = new.lesson_id;

  if v_course_id is null then
    raise exception 'Lesson not found';
  end if;

  if not exists (
    select 1 from public.enrollments e
    where e.course_id = v_course_id and e.learner_id = new.learner_id and e.status = 'active'
  ) then
    raise exception 'An active enrolment is required';
  end if;

  select count(*) into v_total
  from public.course_lessons l
  where l.course_id = v_course_id;

  select count(*) into v_completed
  from public.lesson_progress p
  join public.course_lessons l on l.id = p.lesson_id
  where l.course_id = v_course_id and p.learner_id = new.learner_id;

  if v_total > 0 and v_completed >= v_total then
    insert into public.certificates (learner_id, course_id, enrollment_id, certificate_code)
    select new.learner_id, v_course_id, e.id,
      'SKL-' || upper(substr(md5(new.learner_id::text || v_course_id::text || clock_timestamp()::text || random()::text),1,12))
    from public.enrollments e
    where e.learner_id = new.learner_id and e.course_id = v_course_id and e.status = 'active'
    on conflict (learner_id, course_id) do nothing;
  end if;

  return new;
end;
$$;

revoke all on function public.issue_certificate_after_lesson_progress() from public, anon, authenticated;

drop trigger if exists trg_issue_course_certificate on public.lesson_progress;
create trigger trg_issue_course_certificate
  after insert on public.lesson_progress
  for each row execute function public.issue_certificate_after_lesson_progress();

-- The insert policy ensures the owner and pending status; this trigger securely checks
-- teacher approval and available ledger funds, serializing concurrent withdrawal requests.
create or replace function public.validate_course_withdrawal_request()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_balance bigint;
  v_reserved bigint;
begin
  if auth.uid() is null or new.teacher_id <> auth.uid() then
    raise exception 'A withdrawal request must belong to the signed-in teacher';
  end if;

  if new.status <> 'pending' or new.reviewed_at is not null or new.payout_reference is not null then
    raise exception 'A new withdrawal request must start in pending status';
  end if;

  if not exists (
    select 1 from public.teacher_applications ta
    where ta.user_id = new.teacher_id and ta.status = 'approved'
  ) then
    raise exception 'Only approved teachers can request a withdrawal';
  end if;

  perform pg_advisory_xact_lock(hashtext(new.teacher_id::text));

  select coalesce(sum(w.amount_cents),0)::bigint into v_balance
  from public.wallet_ledger w
  where w.user_id = new.teacher_id and w.account_type = 'teacher' and w.currency = new.currency;

  select coalesce(sum(r.amount_cents),0)::bigint into v_reserved
  from public.withdrawal_requests r
  where r.teacher_id = new.teacher_id and r.currency = new.currency and r.status in ('pending','approved');

  if new.amount_cents > v_balance - v_reserved then
    raise exception 'The requested amount is higher than your available wallet balance';
  end if;

  return new;
end;
$$;

revoke all on function public.validate_course_withdrawal_request() from public, anon, authenticated;

drop trigger if exists trg_validate_course_withdrawal_request on public.withdrawal_requests;
create trigger trg_validate_course_withdrawal_request
  before insert on public.withdrawal_requests
  for each row execute function public.validate_course_withdrawal_request();

grant insert on public.withdrawal_requests to authenticated;
drop policy if exists "Teachers request own withdrawals" on public.withdrawal_requests;
create policy "Teachers request own withdrawals"
  on public.withdrawal_requests for insert to authenticated
  with check (
    teacher_id = (select auth.uid())
    and status = 'pending'
    and reviewed_at is null
    and payout_reference is null
  );
