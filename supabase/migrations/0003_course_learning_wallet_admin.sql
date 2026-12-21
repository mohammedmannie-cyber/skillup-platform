-- SKILLUP course publishing, learner progress, certificates, admin review and wallet accounting.
-- Payment provider credentials are intentionally not included. Paid enrolments remain locked until an
-- administrator records and verifies an external payment reference.

create or replace function public.is_skillup_admin()
returns boolean
language sql
stable
set search_path = pg_catalog
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

revoke all on function public.is_skillup_admin() from public, anon;
grant execute on function public.is_skillup_admin() to authenticated;

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 4 and 120),
  description text not null default '' check (char_length(description) <= 5000),
  category text not null default 'Other' check (char_length(category) between 2 and 60),
  level text not null default 'beginner' check (level in ('beginner','intermediate','advanced')),
  language text not null default 'English' check (char_length(language) between 2 and 40),
  price_cents integer not null default 0 check (price_cents between 0 and 10000000),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'draft'
    check (status in ('draft','pending_review','published','rejected','archived')),
  review_note text,
  reviewed_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists courses_status_created_idx on public.courses(status, created_at desc);
create index if not exists courses_teacher_created_idx on public.courses(teacher_id, created_at desc);

create table if not exists public.course_lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  teacher_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 140),
  content text not null default '' check (char_length(content) <= 20000),
  video_url text check (
    video_url is null or (
      char_length(video_url) <= 1000
      and video_url ~* '^https://'
    )
  ),
  is_preview boolean not null default false,
  position integer not null check (position > 0),
  duration_minutes integer not null default 0 check (duration_minutes between 0 and 600),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(course_id, position)
);

create index if not exists course_lessons_course_position_idx on public.course_lessons(course_id, position);

create table if not exists public.course_orders (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete restrict,
  amount_cents integer not null check (amount_cents > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'awaiting_payment_setup'
    check (status in ('awaiting_payment_setup','pending_payment','paid','failed','refunded')),
  payment_reference text,
  admin_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique(learner_id, course_id)
);

create index if not exists course_orders_status_created_idx on public.course_orders(status, created_at desc);
create index if not exists course_orders_learner_created_idx on public.course_orders(learner_id, created_at desc);

create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete restrict,
  order_id uuid unique references public.course_orders(id) on delete restrict,
  status text not null default 'active' check (status in ('active','completed','refunded')),
  enrolled_at timestamptz not null default now(),
  unique(learner_id, course_id)
);

create index if not exists enrollments_learner_idx on public.enrollments(learner_id, enrolled_at desc);
create index if not exists enrollments_course_idx on public.enrollments(course_id);

create table if not exists public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.course_lessons(id) on delete cascade,
  completed_at timestamptz not null default now(),
  unique(learner_id, lesson_id)
);

create index if not exists lesson_progress_learner_idx on public.lesson_progress(learner_id, completed_at desc);

create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete restrict,
  enrollment_id uuid not null references public.enrollments(id) on delete restrict,
  certificate_code text not null unique,
  issued_at timestamptz not null default now(),
  unique(learner_id, course_id)
);

create table if not exists public.wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete restrict,
  account_type text not null check (account_type in ('teacher','platform')),
  entry_type text not null check (entry_type in ('course_sale_credit','withdrawal_debit','refund_reversal')),
  amount_cents bigint not null check (amount_cents <> 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  course_order_id uuid references public.course_orders(id) on delete restrict,
  withdrawal_request_id uuid,
  description text not null default '',
  created_at timestamptz not null default now(),
  check (
    (account_type = 'teacher' and user_id is not null)
    or (account_type = 'platform' and user_id is null)
  )
);

create unique index if not exists wallet_ledger_order_entry_idx
  on public.wallet_ledger(course_order_id, account_type, entry_type)
  where course_order_id is not null;
create unique index if not exists wallet_ledger_withdrawal_idx
  on public.wallet_ledger(withdrawal_request_id)
  where withdrawal_request_id is not null;
create index if not exists wallet_ledger_user_created_idx on public.wallet_ledger(user_id, created_at desc);

create table if not exists public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references auth.users(id) on delete restrict,
  amount_cents bigint not null check (amount_cents > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  payout_method text not null check (payout_method in ('mobile_money','bank_transfer')),
  payout_details text not null check (char_length(trim(payout_details)) between 5 and 300),
  status text not null default 'pending' check (status in ('pending','approved','rejected','paid')),
  payout_reference text,
  admin_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists withdrawal_requests_status_idx on public.withdrawal_requests(status, created_at desc);
create index if not exists withdrawal_requests_teacher_idx on public.withdrawal_requests(teacher_id, created_at desc);

alter table public.courses enable row level security;
alter table public.course_lessons enable row level security;
alter table public.course_orders enable row level security;
alter table public.enrollments enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.certificates enable row level security;
alter table public.wallet_ledger enable row level security;
alter table public.withdrawal_requests enable row level security;

revoke all on public.courses, public.course_lessons, public.course_orders,
  public.enrollments, public.lesson_progress, public.certificates,
  public.wallet_ledger, public.withdrawal_requests
from public, anon, authenticated;

grant select, insert, update, delete on public.courses to authenticated;
grant select, insert, update, delete on public.course_lessons to authenticated;
grant select, insert, update on public.course_orders to authenticated;
grant select, insert on public.enrollments to authenticated;
grant select, insert, update on public.lesson_progress to authenticated;
grant select on public.certificates, public.wallet_ledger, public.withdrawal_requests to authenticated;
grant update on public.withdrawal_requests to authenticated;

-- Courses: published courses are public to signed-in members; teachers manage their own drafts;
-- only an approved teacher may create courses. Admins review and publish them.
drop policy if exists "Published courses and own courses readable" on public.courses;
create policy "Published courses and own courses readable"
  on public.courses for select to authenticated
  using (status = 'published' or teacher_id = (select auth.uid()) or public.is_skillup_admin());

drop policy if exists "Approved teachers create course drafts" on public.courses;
create policy "Approved teachers create course drafts"
  on public.courses for insert to authenticated
  with check (
    teacher_id = (select auth.uid())
    and status = 'draft'
    and exists (
      select 1 from public.teacher_applications ta
      where ta.user_id = (select auth.uid()) and ta.status = 'approved'
    )
  );

drop policy if exists "Teachers edit courses before publication" on public.courses;
create policy "Teachers edit courses before publication"
  on public.courses for update to authenticated
  using (teacher_id = (select auth.uid()) and status in ('draft','pending_review','rejected'))
  with check (teacher_id = (select auth.uid()) and status in ('draft','pending_review'));

drop policy if exists "Teachers delete unpublished course drafts" on public.courses;
create policy "Teachers delete unpublished course drafts"
  on public.courses for delete to authenticated
  using (teacher_id = (select auth.uid()) and status in ('draft','rejected'));

drop policy if exists "Admins manage all courses" on public.courses;
create policy "Admins manage all courses"
  on public.courses for all to authenticated
  using (public.is_skillup_admin())
  with check (public.is_skillup_admin());

-- Lessons: visible to course owners, admins, enrolled learners and viewers of published courses.
drop policy if exists "Course lessons readable by eligible users" on public.course_lessons;
create policy "Course lessons readable by eligible users"
  on public.course_lessons for select to authenticated
  using (
    public.is_skillup_admin()
    or teacher_id = (select auth.uid())
    or exists (
      select 1 from public.courses c
      where c.id = course_id and c.status = 'published' and public.course_lessons.is_preview = true
    )
    or exists (
      select 1 from public.enrollments e
      where e.course_id = course_id and e.learner_id = (select auth.uid()) and e.status = 'active'
    )
  );

drop policy if exists "Teachers add lessons to unpublished courses" on public.course_lessons;
create policy "Teachers add lessons to unpublished courses"
  on public.course_lessons for insert to authenticated
  with check (
    teacher_id = (select auth.uid())
    and exists (
      select 1 from public.courses c
      where c.id = course_id and c.teacher_id = (select auth.uid())
        and c.status in ('draft','pending_review','rejected')
    )
  );

drop policy if exists "Teachers edit lessons on unpublished courses" on public.course_lessons;
create policy "Teachers edit lessons on unpublished courses"
  on public.course_lessons for update to authenticated
  using (
    teacher_id = (select auth.uid())
    and exists (
      select 1 from public.courses c
      where c.id = course_id and c.teacher_id = (select auth.uid())
        and c.status in ('draft','pending_review','rejected')
    )
  )
  with check (
    teacher_id = (select auth.uid())
    and exists (
      select 1 from public.courses c
      where c.id = course_id and c.teacher_id = (select auth.uid())
        and c.status in ('draft','pending_review','rejected')
    )
  );

drop policy if exists "Teachers delete lessons on unpublished courses" on public.course_lessons;
create policy "Teachers delete lessons on unpublished courses"
  on public.course_lessons for delete to authenticated
  using (
    teacher_id = (select auth.uid())
    and exists (
      select 1 from public.courses c
      where c.id = course_id and c.teacher_id = (select auth.uid())
        and c.status in ('draft','pending_review','rejected')
    )
  );

drop policy if exists "Admins manage all course lessons" on public.course_lessons;
create policy "Admins manage all course lessons"
  on public.course_lessons for all to authenticated
  using (public.is_skillup_admin())
  with check (public.is_skillup_admin());

-- A learner can create only their own unpaid checkout request for the exact published course price.
drop policy if exists "Learners read own course orders" on public.course_orders;
create policy "Learners read own course orders"
  on public.course_orders for select to authenticated
  using (learner_id = (select auth.uid()) or public.is_skillup_admin());

drop policy if exists "Learners request own course enrolment" on public.course_orders;
create policy "Learners request own course enrolment"
  on public.course_orders for insert to authenticated
  with check (
    learner_id = (select auth.uid())
    and status = 'awaiting_payment_setup'
    and payment_reference is null
    and exists (
      select 1 from public.courses c
      where c.id = course_id and c.status = 'published'
        and c.price_cents = amount_cents and c.currency = course_orders.currency
        and c.teacher_id <> (select auth.uid())
    )
  );

drop policy if exists "Admins review course orders" on public.course_orders;
create policy "Admins review course orders"
  on public.course_orders for update to authenticated
  using (public.is_skillup_admin())
  with check (public.is_skillup_admin());

-- Free courses can create an enrolment directly. Paid-course enrolments are created only
-- by the trusted payment confirmation trigger below.
drop policy if exists "Learners read own enrolments" on public.enrollments;
create policy "Learners read own enrolments"
  on public.enrollments for select to authenticated
  using (learner_id = (select auth.uid()) or public.is_skillup_admin());

drop policy if exists "Learners enrol in free published courses" on public.enrollments;
create policy "Learners enrol in free published courses"
  on public.enrollments for insert to authenticated
  with check (
    learner_id = (select auth.uid())
    and status = 'active'
    and order_id is null
    and exists (
      select 1 from public.courses c
      where c.id = course_id and c.status = 'published' and c.price_cents = 0
    )
  );

drop policy if exists "Admins manage enrolments" on public.enrollments;
create policy "Admins manage enrolments"
  on public.enrollments for all to authenticated
  using (public.is_skillup_admin())
  with check (public.is_skillup_admin());

-- Progress is private to the learner and is allowed only for an active enrolment.
drop policy if exists "Learners read own lesson progress" on public.lesson_progress;
create policy "Learners read own lesson progress"
  on public.lesson_progress for select to authenticated
  using (learner_id = (select auth.uid()) or public.is_skillup_admin());

drop policy if exists "Enrolled learners mark lessons complete" on public.lesson_progress;
create policy "Enrolled learners mark lessons complete"
  on public.lesson_progress for insert to authenticated
  with check (
    learner_id = (select auth.uid())
    and exists (
      select 1
      from public.course_lessons l
      join public.enrollments e on e.course_id = l.course_id
      where l.id = lesson_id and e.learner_id = (select auth.uid()) and e.status = 'active'
    )
  );

drop policy if exists "Learners update own lesson completion" on public.lesson_progress;
create policy "Learners update own lesson completion"
  on public.lesson_progress for update to authenticated
  using (learner_id = (select auth.uid()))
  with check (learner_id = (select auth.uid()));

drop policy if exists "Admins read lesson progress" on public.lesson_progress;
create policy "Admins read lesson progress"
  on public.lesson_progress for all to authenticated
  using (public.is_skillup_admin())
  with check (public.is_skillup_admin());

drop policy if exists "Learners read own certificates" on public.certificates;
create policy "Learners read own certificates"
  on public.certificates for select to authenticated
  using (learner_id = (select auth.uid()) or public.is_skillup_admin());

drop policy if exists "Learners read own wallet ledger" on public.wallet_ledger;
create policy "Learners read own wallet ledger"
  on public.wallet_ledger for select to authenticated
  using (user_id = (select auth.uid()) or public.is_skillup_admin());

drop policy if exists "Teachers read own withdrawal requests" on public.withdrawal_requests;
create policy "Teachers read own withdrawal requests"
  on public.withdrawal_requests for select to authenticated
  using (teacher_id = (select auth.uid()) or public.is_skillup_admin());

drop policy if exists "Admins review withdrawal requests" on public.withdrawal_requests;
create policy "Admins review withdrawal requests"
  on public.withdrawal_requests for update to authenticated
  using (public.is_skillup_admin())
  with check (public.is_skillup_admin());

-- Only trusted trigger execution can credit course revenue. The 80/20 split is booked once,
-- after an admin records a verified external payment reference and marks the order paid.
create or replace function public.handle_course_order_paid()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_teacher_id uuid;
  v_teacher_share bigint;
  v_platform_share bigint;
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    if new.payment_reference is null or char_length(trim(new.payment_reference)) < 4 then
      raise exception 'A verified payment reference is required before enrolment is activated';
    end if;

    select c.teacher_id
      into v_teacher_id
      from public.courses c
      where c.id = new.course_id and c.status = 'published';

    if v_teacher_id is null then
      raise exception 'The course is not available for purchase';
    end if;

    v_teacher_share := floor(new.amount_cents::numeric * 0.80)::bigint;
    v_platform_share := new.amount_cents::bigint - v_teacher_share;

    insert into public.enrollments (learner_id, course_id, order_id, status)
      values (new.learner_id, new.course_id, new.id, 'active')
      on conflict (learner_id, course_id) do nothing;

    insert into public.wallet_ledger
      (user_id, account_type, entry_type, amount_cents, currency, course_order_id, description)
      values
      (v_teacher_id, 'teacher', 'course_sale_credit', v_teacher_share, new.currency, new.id, '80% teacher share from confirmed course sale'),
      (null, 'platform', 'course_sale_credit', v_platform_share, new.currency, new.id, '20% SKILLUP platform share from confirmed course sale')
      on conflict do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.handle_course_order_paid() from public, anon, authenticated;

drop trigger if exists trg_handle_course_order_paid on public.course_orders;
create trigger trg_handle_course_order_paid
  after update of status on public.course_orders
  for each row execute function public.handle_course_order_paid();

-- Certificate issuance is a tightly scoped RPC. It checks the caller, active enrolment,
-- at least one lesson, and completion of every course lesson before issuing a unique code.
create or replace function public.issue_course_certificate(p_course_id uuid)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_learner_id uuid := auth.uid();
  v_enrollment_id uuid;
  v_total_lessons integer;
  v_completed_lessons integer;
  v_code text;
begin
  if v_learner_id is null then
    raise exception 'Sign in to request a certificate';
  end if;

  select e.id into v_enrollment_id
    from public.enrollments e
    where e.course_id = p_course_id and e.learner_id = v_learner_id and e.status = 'active';

  if v_enrollment_id is null then
    raise exception 'An active course enrolment is required';
  end if;

  select count(*) into v_total_lessons
    from public.course_lessons l where l.course_id = p_course_id;

  if v_total_lessons = 0 then
    raise exception 'This course has no lessons yet';
  end if;

  select count(*) into v_completed_lessons
    from public.lesson_progress p
    join public.course_lessons l on l.id = p.lesson_id
    where l.course_id = p_course_id and p.learner_id = v_learner_id;

  if v_completed_lessons < v_total_lessons then
    raise exception 'Complete every lesson before requesting your certificate';
  end if;

  v_code := 'SKL-' || upper(substr(md5(v_learner_id::text || p_course_id::text || clock_timestamp()::text || random()::text),1,12));

  insert into public.certificates (learner_id, course_id, enrollment_id, certificate_code)
    values (v_learner_id, p_course_id, v_enrollment_id, v_code)
    on conflict (learner_id, course_id) do nothing;

  select c.certificate_code into v_code
    from public.certificates c
    where c.learner_id = v_learner_id and c.course_id = p_course_id;

  return v_code;
end;
$$;

revoke all on function public.issue_course_certificate(uuid) from public, anon;
grant execute on function public.issue_course_certificate(uuid) to authenticated;

-- Withdrawal request RPC serializes requests per teacher and reserves existing pending/approved
-- requests when checking available ledger balance. No client can create ledger debits.
create or replace function public.request_course_withdrawal(
  p_amount_cents bigint,
  p_currency text,
  p_payout_method text,
  p_payout_details text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_teacher_id uuid := auth.uid();
  v_balance bigint;
  v_reserved bigint;
  v_request_id uuid;
begin
  if v_teacher_id is null then
    raise exception 'Sign in to request a withdrawal';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'Enter a valid withdrawal amount';
  end if;
  if p_currency !~ '^[A-Z]{3}$' then
    raise exception 'Choose a valid wallet currency';
  end if;
  if p_payout_method not in ('mobile_money','bank_transfer') then
    raise exception 'Choose a supported payout method';
  end if;
  if p_payout_details is null or char_length(trim(p_payout_details)) < 5 or char_length(p_payout_details) > 300 then
    raise exception 'Enter payout details between 5 and 300 characters';
  end if;
  if not exists (
    select 1 from public.teacher_applications ta
    where ta.user_id = v_teacher_id and ta.status = 'approved'
  ) then
    raise exception 'Only approved teachers can request a withdrawal';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_teacher_id::text));

  select coalesce(sum(w.amount_cents),0)::bigint into v_balance
    from public.wallet_ledger w
    where w.user_id = v_teacher_id and w.account_type = 'teacher' and w.currency = p_currency;

  select coalesce(sum(r.amount_cents),0)::bigint into v_reserved
    from public.withdrawal_requests r
    where r.teacher_id = v_teacher_id and r.currency = p_currency and r.status in ('pending','approved');

  if p_amount_cents > v_balance - v_reserved then
    raise exception 'The requested amount is higher than your available wallet balance';
  end if;

  insert into public.withdrawal_requests
    (teacher_id, amount_cents, currency, payout_method, payout_details, status)
    values (v_teacher_id, p_amount_cents, p_currency, p_payout_method, trim(p_payout_details), 'pending')
    returning id into v_request_id;

  return v_request_id;
end;
$$;

revoke all on function public.request_course_withdrawal(bigint, text, text, text) from public, anon;
grant execute on function public.request_course_withdrawal(bigint, text, text, text) to authenticated;

create or replace function public.handle_withdrawal_paid()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    if old.status <> 'approved' then
      raise exception 'A withdrawal must be approved before it can be marked paid';
    end if;
    if new.payout_reference is null or char_length(trim(new.payout_reference)) < 4 then
      raise exception 'A verified payout reference is required';
    end if;

    insert into public.wallet_ledger
      (user_id, account_type, entry_type, amount_cents, currency, withdrawal_request_id, description)
      values
      (new.teacher_id, 'teacher', 'withdrawal_debit', -new.amount_cents, new.currency, new.id, 'Approved teacher withdrawal paid')
      on conflict do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.handle_withdrawal_paid() from public, anon, authenticated;

drop trigger if exists trg_handle_withdrawal_paid on public.withdrawal_requests;
create trigger trg_handle_withdrawal_paid
  after update of status on public.withdrawal_requests
  for each row execute function public.handle_withdrawal_paid();

-- Allow admin review of teacher applications; applicants cannot change their own review fields.
grant update on public.teacher_applications to authenticated;
drop policy if exists "Admins review teacher applications" on public.teacher_applications;
create policy "Admins review teacher applications"
  on public.teacher_applications for update to authenticated
  using (public.is_skillup_admin())
  with check (public.is_skillup_admin());
drop policy if exists "Admins read all teacher applications" on public.teacher_applications;
create policy "Admins read all teacher applications"
  on public.teacher_applications for select to authenticated
  using (public.is_skillup_admin());

-- Ensure admins can see and review the queues without exposing them to ordinary members.


-- Grant the founder profile an administrator role in trusted app metadata.
-- This role is not stored in user-editable profile metadata.
update auth.users u
set raw_app_meta_data = coalesce(u.raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role','admin')
from public.profiles p
where p.id = u.id
  and p.full_name = 'Mohammed Mannie';
