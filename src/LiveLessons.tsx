import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import {
  AlertCircle, ArrowLeft, CalendarDays, Camera, CameraOff, CheckCircle2,
  Clock3, Mic, MicOff, PhoneOff, RefreshCw, ShieldCheck, UserRound, Video,
} from "lucide-react";

type LessonSession = {
  id: string; teacher_id: string; session_type: "one_to_one" | "group_class" | "workshop";
  title: string; description: string; scheduled_start: string; duration_minutes: number;
  price_cents: number; currency: string;
  status: "scheduled" | "booked" | "in_progress" | "completed" | "cancelled";
  max_students: number; created_at: string;
};
type LessonBooking = {
  id: string; session_id: string; teacher_id: string; learner_id: string;
  status: "awaiting_payment" | "confirmed" | "cancelled" | "completed" | "no_show";
  payment_status: "not_required" | "pending" | "paid" | "cancelled" | "refund_requested" | "refunded";
  amount_cents: number; currency: string; payment_reference: string | null;
  refund_reference: string | null;
  teacher_joined_at: string | null; learner_joined_at: string | null;
  teacher_left_at: string | null; learner_left_at: string | null;
  created_at: string;
};
type LiveLessonSettings = { id: boolean; platform_commission_bps: number | null };
type Props = { client: SupabaseClient | null; user: User; isAdmin: boolean; isApprovedTeacher: boolean };

const localDateTimeAfter = (minutes: number) => {
  const date = new Date(Date.now() + minutes * 60_000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};
const formatMoney = (cents: number, currency = "USD") =>
  new Intl.NumberFormat(undefined, { style: "currency", currency }).format(cents / 100);
const formatDateTime = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  });
const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Please try again.";
const isInsideJoinWindow = (session: LessonSession) => {
  const start = new Date(session.scheduled_start).getTime();
  const now = Date.now();
  return now >= start - 15 * 60_000
    && now <= start + session.duration_minutes * 60_000 + 60 * 60_000;
};

export default function LiveLessons({ client, user, isAdmin, isApprovedTeacher }: Props) {
  const [sessions, setSessions] = useState<LessonSession[]>([]);
  const [bookings, setBookings] = useState<LessonBooking[]>([]);
  const [settings, setSettings] = useState<LiveLessonSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startsAt, setStartsAt] = useState(() => localDateTimeAfter(60));
  const [duration, setDuration] = useState("30");
  const [price, setPrice] = useState("0");
  const [paymentReferences, setPaymentReferences] = useState<Record<string, string>>({});
  const [refundReferences, setRefundReferences] = useState<Record<string, string>>({});
  const [commissionPercent, setCommissionPercent] = useState("");
  const [activeBooking, setActiveBooking] = useState<LessonBooking | null>(null);

  const refresh = async () => {
    if (!client) {
      setError("SKILLUP's database is not configured.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [sessionResult, bookingResult, settingResult] = await Promise.all([
        client.from("live_lesson_sessions")
          .select("id,teacher_id,session_type,title,description,scheduled_start,duration_minutes,price_cents,currency,status,max_students,created_at")
          .order("scheduled_start", { ascending: true }).limit(100),
        client.from("live_lesson_bookings")
          .select("id,session_id,teacher_id,learner_id,status,payment_status,amount_cents,currency,payment_reference,refund_reference,teacher_joined_at,learner_joined_at,teacher_left_at,learner_left_at,created_at")
          .order("created_at", { ascending: false }).limit(100),
        isAdmin
          ? client.from("live_lesson_settings").select("id,platform_commission_bps").eq("id", true).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);
      const firstError = sessionResult.error || bookingResult.error || settingResult.error;
      if (firstError) throw firstError;
      const nextSettings = (settingResult.data ?? null) as LiveLessonSettings | null;
      setSessions((sessionResult.data ?? []) as LessonSession[]);
      setBookings((bookingResult.data ?? []) as LessonBooking[]);
      setSettings(nextSettings);
      setCommissionPercent(nextSettings?.platform_commission_bps == null
        ? "" : String(nextSettings.platform_commission_bps / 100));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void refresh(); }, [client, user.id, isAdmin]);

  const sessionsById = useMemo(
    () => new Map(sessions.map((session) => [session.id, session])), [sessions],
  );
  const availableSessions = useMemo(
    () => sessions.filter((session) =>
      session.session_type === "one_to_one" && session.status === "scheduled"
      && session.teacher_id !== user.id
      && new Date(session.scheduled_start).getTime() > Date.now()),
    [sessions, user.id],
  );
  const mySessions = useMemo(
    () => sessions.filter((session) => session.teacher_id === user.id), [sessions, user.id],
  );
  const myBookings = useMemo(
    () => isAdmin ? bookings : bookings.filter((booking) => booking.learner_id === user.id || booking.teacher_id === user.id),
    [bookings, user.id, isAdmin],
  );
  const adminPayments = useMemo(
    () => bookings.filter((booking) => booking.status === "awaiting_payment" && booking.payment_reference),
    [bookings],
  );
  const adminRefunds = useMemo(
    () => bookings.filter((booking) => booking.payment_status === "refund_requested"), [bookings],
  );
  const setSuccess = (message: string) => { setNotice(message); setError(""); };

  const runAction = async (action: () => Promise<void>) => {
    setBusy(true); setError(""); setNotice("");
    try { await action(); } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  };

  const createSession = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!client || !isApprovedTeacher) return;
    const priceNumber = Number(price);
    const startDate = new Date(startsAt);
    if (!title.trim() || title.trim().length < 4) { setError("Give your lesson a title of at least 4 characters."); return; }
    if (!Number.isFinite(startDate.getTime()) || startDate.getTime() <= Date.now()) { setError("Choose a future date and time."); return; }
    if (!Number.isFinite(priceNumber) || priceNumber < 0 || priceNumber > 100000) { setError("Enter a valid price between $0 and $100,000."); return; }
    await runAction(async () => {
      const { error: insertError } = await client.from("live_lesson_sessions").insert({
        teacher_id: user.id, session_type: "one_to_one", title: title.trim(),
        description: description.trim(), scheduled_start: startDate.toISOString(),
        duration_minutes: Number(duration), price_cents: Math.round(priceNumber * 100),
        currency: "USD", status: "scheduled", max_students: 1,
      });
      if (insertError) throw insertError;
      setTitle(""); setDescription(""); setStartsAt(localDateTimeAfter(60)); setPrice("0");
      await refresh(); setSuccess("Your one-to-one lesson is now listed for booking.");
    });
  };

  const bookSession = async (session: LessonSession) => {
    if (!client) return;
    await runAction(async () => {
      const { data, error: bookingError } = await client.rpc("book_live_lesson", { p_session_id: session.id });
      if (bookingError) throw bookingError;
      await refresh();
      const booking = data as LessonBooking;
      setSuccess(booking?.status === "confirmed"
        ? "Your free lesson is confirmed. The Join button becomes available 15 minutes before the lesson."
        : "Your paid lesson is reserved. Arrange payment with the teacher, submit your payment reference below, and wait for admin verification before joining.");
    });
  };

  const submitPaymentReference = async (bookingId: string) => {
    if (!client) return;
    const reference = (paymentReferences[bookingId] ?? "").trim();
    if (reference.length < 3) { setError("Enter the payment reference you received from your payment provider."); return; }
    await runAction(async () => {
      const { error: submitError } = await client.rpc("submit_live_lesson_payment_reference", {
        p_booking_id: bookingId, p_payment_reference: reference,
      });
      if (submitError) throw submitError;
      setPaymentReferences((current) => ({ ...current, [bookingId]: "" }));
      await refresh();
      setSuccess("Payment reference submitted. Your lesson becomes joinable after an administrator verifies the payment.");
    });
  };

  const cancelBooking = async (booking: LessonBooking) => {
    if (!client) return;
    const reason = window.prompt("Optional cancellation reason:") ?? "";
    await runAction(async () => {
      const { error: cancelError } = await client.rpc("cancel_live_lesson_booking", {
        p_booking_id: booking.id, p_reason: reason,
      });
      if (cancelError) throw cancelError;
      await refresh();
      setSuccess(booking.payment_status === "paid"
        ? "Cancellation recorded. A refund is now pending admin handling." : "Booking cancelled.");
    });
  };

  const cancelSlot = async (session: LessonSession) => {
    if (!client) return;
    await runAction(async () => {
      const { error: cancelError } = await client.rpc("cancel_live_lesson_session", { p_session_id: session.id });
      if (cancelError) throw cancelError;
      await refresh(); setSuccess("The unbooked lesson slot has been cancelled.");
    });
  };

  const saveCommission = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!client || !isAdmin) return;
    const percent = Number(commissionPercent);
    if (!commissionPercent.trim() || !Number.isFinite(percent) || percent < 0 || percent > 100) {
      setError("Enter a live-session commission from 0% to 100%. Leave it blank until a rate is approved."); return;
    }
    await runAction(async () => {
      const { error: saveError } = await client.rpc("admin_set_live_lesson_commission", {
        p_platform_commission_bps: Math.round(percent * 100),
      });
      if (saveError) throw saveError;
      await refresh(); setSuccess("The separate live-session commission setting has been saved.");
    });
  };

  const confirmPayment = async (booking: LessonBooking) => {
    if (!client) return;
    await runAction(async () => {
      const { error: confirmError } = await client.rpc("admin_confirm_live_lesson_payment", { p_booking_id: booking.id });
      if (confirmError) throw confirmError;
      await refresh(); setSuccess("Payment verified. The configured live-session split has been posted to the teacher and platform ledgers.");
    });
  };

  const resolveRefund = async (booking: LessonBooking) => {
    if (!client) return;
    const reference = (refundReferences[booking.id] ?? "").trim();
    if (reference.length < 3) { setError("Enter the reference for the refund that has actually been sent."); return; }
    await runAction(async () => {
      const { error: refundError } = await client.rpc("admin_resolve_live_lesson_refund", {
        p_booking_id: booking.id, p_refund_reference: reference,
      });
      if (refundError) throw refundError;
      setRefundReferences((current) => ({ ...current, [booking.id]: "" }));
      await refresh(); setSuccess("Refund recorded and the original live-lesson wallet entries reversed.");
    });
  };

  if (activeBooking) {
    const session = sessionsById.get(activeBooking.session_id);
    return <LiveCallRoom client={client} booking={activeBooking}
      sessionTitle={session?.title ?? "Private lesson"}
      isTeacher={activeBooking.teacher_id === user.id}
      onClose={() => { setActiveBooking(null); void refresh(); }} />;
  }

  if (!client) {
    return <section className="page-section live-lessons-page"><div className="live-empty"><AlertCircle/><h2>Live lessons are unavailable</h2><p>SKILLUP's database connection is not configured.</p></div></section>;
  }

  return (
    <section className="page-section live-lessons-page">
      <div className="live-page-heading">
        <div>
          <span className="eyebrow"><Video size={14}/> LIVE LEARNING</span>
          <h1 className="page-title">Learn face to face. <em>Grow together.</em></h1>
          <p>Book a private lesson with an approved teacher, meet in a secure live classroom, and learn directly.</p>
        </div>
        <div className="live-heading-mark"><Video size={30}/><span>1 : 1</span></div>
      </div>

      {notice && <div className="live-notice success" role="status"><CheckCircle2 size={18}/>{notice}</div>}
      {error && <div className="live-notice error" role="alert"><AlertCircle size={18}/>{error}</div>}

      <div className="live-section-title">
        <div><span className="eyebrow">DISCOVER</span><h2>Available private lessons</h2></div>
        <button className="live-refresh" type="button" onClick={() => void refresh()} disabled={loading || busy}><RefreshCw size={16}/> Refresh</button>
      </div>

      {loading ? <div className="live-loading"><RefreshCw className="spin" size={20}/> Loading live lessons…</div> : (
        availableSessions.length ? (
          <div className="live-session-grid">
            {availableSessions.map((session) => (
              <article className="live-session-card" key={session.id}>
                <div className="live-card-top"><span className="live-type-pill"><Video size={13}/> One-to-one</span><strong>{session.price_cents === 0 ? "Free" : formatMoney(session.price_cents, session.currency)}</strong></div>
                <h3>{session.title}</h3>
                <p>{session.description || "A private live lesson with an approved SKILLUP teacher."}</p>
                <div className="live-session-meta">
                  <span><CalendarDays size={15}/>{formatDateTime(session.scheduled_start)}</span>
                  <span><Clock3 size={15}/>{session.duration_minutes} minutes</span>
                </div>
                <button type="button" className="live-primary-button" onClick={() => void bookSession(session)} disabled={busy}>
                  {session.price_cents === 0 ? "Book free lesson" : "Reserve paid lesson"}
                </button>
              </article>
            ))}
          </div>
        ) : <div className="live-empty"><CalendarDays size={28}/><h3>No private lesson slots yet</h3><p>Approved teachers can publish available times. Check again soon.</p></div>
      )}

      {isApprovedTeacher && (
        <div className="live-teacher-panel">
          <div className="live-section-title">
            <div><span className="eyebrow">TEACHER STUDIO</span><h2>Offer a private lesson</h2></div>
            <span className="live-approved"><ShieldCheck size={15}/> Approved teacher</span>
          </div>
          <form className="live-create-form" onSubmit={createSession}>
            <label>Lesson title
              <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder="e.g. Beginner French conversation" required/>
            </label>
            <label>What will students learn?
              <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={3} placeholder="Describe the lesson and any payment arrangements for paid lessons."/>
            </label>
            <div className="live-form-grid">
              <label>Start date and time
                <input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} required/>
              </label>
              <label>Duration
                <select value={duration} onChange={(event) => setDuration(event.target.value)}>
                  <option value="15">15 minutes</option><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">60 minutes</option><option value="90">90 minutes</option><option value="120">2 hours</option>
                </select>
              </label>
              <label>Price (USD)
                <input type="number" min="0" max="100000" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} required/>
              </label>
            </div>
            <p className="live-form-hint">Free lessons confirm immediately. Paid lessons require a payment reference and admin verification before either participant can join.</p>
            <button className="live-primary-button" type="submit" disabled={busy}><CalendarDays size={17}/> Publish available time</button>
          </form>

          <div className="live-my-slots">
            <h3>Your scheduled lessons</h3>
            {mySessions.length ? mySessions.map((session) => (
              <div className="live-list-row" key={session.id}>
                <div><b>{session.title}</b><small>{formatDateTime(session.scheduled_start)} · {session.status.replace(/_/g, " ")}</small></div>
                <div className="live-row-actions">
                  {session.status === "scheduled" && <button type="button" className="live-quiet-button" onClick={() => void cancelSlot(session)} disabled={busy}>Cancel slot</button>}
                  <span>{session.price_cents === 0 ? "Free" : formatMoney(session.price_cents, session.currency)}</span>
                </div>
              </div>
            )) : <p className="live-muted">You have not published any lesson times yet.</p>}
          </div>
        </div>
      )}

      <div className="live-my-bookings">
        <div className="live-section-title"><div><span className="eyebrow">YOUR CLASSROOM</span><h2>My lesson bookings</h2></div></div>
        {myBookings.length ? myBookings.map((booking) => {
          const session = sessionsById.get(booking.session_id);
          const isTeacher = booking.teacher_id === user.id;
          const isParticipant = isTeacher || booking.learner_id === user.id;
          const canJoin = isParticipant && booking.status === "confirmed" && session && isInsideJoinWindow(session);
          const joinOpensAt = session ? new Date(new Date(session.scheduled_start).getTime() - 15 * 60_000) : null;
          return (
            <article className="live-booking-card" key={booking.id}>
              <div className="live-booking-info">
                <span className="live-type-pill"><Video size={13}/> {isAdmin && !isParticipant ? "Admin review" : isTeacher ? "You are teaching" : "Your lesson"}</span>
                <h3>{session?.title ?? "Private lesson"}</h3>
                <p>{session ? formatDateTime(session.scheduled_start) + " · " + session.duration_minutes + " minutes" : "Lesson details unavailable"}</p>
                <div className="live-status-line">
                  <span className={"live-status-pill " + booking.status}>{booking.status.replace(/_/g, " ")}</span>
                  <span className={"live-status-pill " + booking.payment_status}>{booking.payment_status.replace(/_/g, " ")}</span>
                  <b>{booking.amount_cents === 0 ? "Free" : formatMoney(booking.amount_cents, booking.currency)}</b>
                </div>
                {booking.status === "awaiting_payment" && booking.payment_status === "pending" && booking.learner_id === user.id && (
                  <div className="live-payment-reference">
                    <label>Payment reference
                      <input value={paymentReferences[booking.id] ?? booking.payment_reference ?? ""} onChange={(event) => setPaymentReferences((current) => ({ ...current, [booking.id]: event.target.value }))} placeholder="Enter transaction/reference ID" maxLength={200}/>
                    </label>
                    <button className="live-secondary-button" type="button" onClick={() => void submitPaymentReference(booking.id)} disabled={busy || Boolean(booking.payment_reference)}>Submit reference</button>
                    {booking.payment_reference && <small>Reference submitted. Waiting for admin verification.</small>}
                  </div>
                )}
                {(booking.teacher_joined_at || booking.learner_joined_at) && <p className="live-attendance-note"><ShieldCheck size={14}/> Attendance — Teacher: {booking.teacher_joined_at ? "joined " + new Date(booking.teacher_joined_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "not joined"} · Student: {booking.learner_joined_at ? "joined " + new Date(booking.learner_joined_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "not joined"}</p>}
                {booking.payment_status === "refund_requested" && <p className="live-refund-note">Refund requested. An administrator must verify the external refund before the slot becomes available again.</p>}
                {booking.status === "confirmed" && session && !canJoin && (
                  <p className="live-form-hint">Join opens 15 minutes before the scheduled start: {joinOpensAt?.toLocaleString()}.</p>
                )}
              </div>
              <div className="live-booking-actions">
                {canJoin && <button type="button" className="live-primary-button" onClick={() => setActiveBooking(booking)}><Video size={17}/> Join lesson</button>}
                {(booking.status === "awaiting_payment" || booking.status === "confirmed") && (isParticipant || isAdmin) && (
                  <button type="button" className="live-quiet-button" onClick={() => void cancelBooking(booking)} disabled={busy}>Cancel booking</button>
                )}
              </div>
            </article>
          );
        }) : <div className="live-empty compact"><UserRound size={24}/><p>Your upcoming and recent lesson bookings will appear here.</p></div>}
      </div>

      {isAdmin && (
        <section className="live-admin-panel">
          <div className="live-section-title"><div><span className="eyebrow">ADMIN CONTROL</span><h2>Live lesson oversight</h2></div><span className="live-approved"><ShieldCheck size={15}/> Admin</span></div>
          <div className="live-admin-list">
            <h3>Session moderation</h3>
            {sessions.length ? sessions.map((session) => {
              const booking = bookings.find((item) => item.session_id === session.id);
              const canCancelSlot = session.status === "scheduled";
              const canCancelBooking = Boolean(booking && (booking.status === "awaiting_payment" || booking.status === "confirmed"));
              return (
                <div className="live-admin-row" key={session.id}>
                  <div>
                    <b>{session.title}</b>
                    <small>{formatDateTime(session.scheduled_start)} · Teacher {session.teacher_id.slice(0, 8)} · {session.status.replace(/_/g, " ")}</small>
                    {booking && <small>Booking: {booking.status.replace(/_/g, " ")} · Payment: {booking.payment_status.replace(/_/g, " ")}</small>}
                  </div>
                  {canCancelSlot
                    ? <button className="live-quiet-button" type="button" onClick={() => void cancelSlot(session)} disabled={busy}>Cancel unbooked slot</button>
                    : canCancelBooking && booking
                      ? <button className="live-quiet-button" type="button" onClick={() => void cancelBooking(booking)} disabled={busy}>Cancel booking / request refund</button>
                      : <span className="live-muted">No moderation action available</span>}
                </div>
              );
            }) : <p className="live-muted">No live lesson sessions are scheduled.</p>}
          </div>

          <form className="live-commission-form" onSubmit={saveCommission}>
            <div><b>Live-session platform commission</b><p>This is independent of the 80/20 course split. It remains unset until you approve a live-lesson rate.</p></div>
            <label>Platform commission (%)
              <input type="number" min="0" max="100" step="0.5" value={commissionPercent} onChange={(event) => setCommissionPercent(event.target.value)} placeholder="Not approved yet"/>
            </label>
            <button type="submit" className="live-secondary-button" disabled={busy}>Save separate rate</button>
            <small>{settings?.platform_commission_bps == null
              ? "No live-session commission approved yet. Paid bookings cannot be confirmed until this is configured."
              : "Current live-session commission: " + (settings.platform_commission_bps / 100).toFixed(2) + "%."}</small>
          </form>

          <div className="live-admin-list">
            <h3>Payments awaiting verification</h3>
            {adminPayments.length ? adminPayments.map((booking) => (
              <div className="live-admin-row" key={booking.id}>
                <div><b>{sessionsById.get(booking.session_id)?.title ?? "Private lesson"}</b><small>Reference: {booking.payment_reference} · {formatMoney(booking.amount_cents, booking.currency)}</small></div>
                <button className="live-secondary-button" type="button" onClick={() => void confirmPayment(booking)} disabled={busy || settings?.platform_commission_bps == null}>Verify payment</button>
              </div>
            )) : <p className="live-muted">No submitted payments are waiting for review.</p>}
          </div>

          <div className="live-admin-list">
            <h3>Refunds awaiting completion</h3>
            {adminRefunds.length ? adminRefunds.map((booking) => (
              <div className="live-admin-row refund" key={booking.id}>
                <div><b>{sessionsById.get(booking.session_id)?.title ?? "Private lesson"}</b><small>Refund requested · {formatMoney(booking.amount_cents, booking.currency)}</small></div>
                <div className="live-refund-actions">
                  <input value={refundReferences[booking.id] ?? ""} onChange={(event) => setRefundReferences((current) => ({ ...current, [booking.id]: event.target.value }))} placeholder="Completed refund reference" maxLength={200}/>
                  <button className="live-secondary-button" type="button" onClick={() => void resolveRefund(booking)} disabled={busy}>Record refund sent</button>
                </div>
              </div>
            )) : <p className="live-muted">No refunds are waiting for review.</p>}
            <p className="live-form-hint">Only record a refund after the money has actually been returned outside SKILLUP. Recording it reverses the matching wallet entries.</p>
          </div>
        </section>
      )}
    </section>
  );
}

type RemoteAgoraUser = {
  videoTrack?: { play: (container?: HTMLElement | string) => void } | null;
  audioTrack?: { play: () => void } | null;
};

type CallRoomProps = {
  client: SupabaseClient | null; booking: LessonBooking;
  sessionTitle: string; isTeacher: boolean; onClose: () => void;
};

function LiveCallRoom({ client, booking, sessionTitle, isTeacher, onClose }: CallRoomProps) {
  const localVideoRef = useRef<HTMLDivElement | null>(null);
  const remoteVideoRef = useRef<HTMLDivElement | null>(null);
  const localTracksRef = useRef<{ audio: any; video: any | null } | null>(null);
  const [callStatus, setCallStatus] = useState("Connecting securely…");
  const [callError, setCallError] = useState("");
  const [remotePresent, setRemotePresent] = useState(false);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    if (!client) return;
    let disposed = false;
    let rtc: any = null;
    let audioTrack: any = null;
    let videoTrack: any = null;

    const connect = async () => {
      try {
        const { data, error } = await client.functions.invoke("agora-token", { body: { bookingId: booking.id } });
        if (error) throw new Error(error.message || "Could not request a secure Agora token.");
        if (!data?.appId || !data?.channel || !data?.token || data?.uid == null) {
          throw new Error(data?.error || "The secure live lesson token was not returned.");
        }
        if (disposed) return;

        const agoraSdk = await import("agora-rtc-sdk-ng");
        const AgoraRTC = agoraSdk.default;
        rtc = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
        rtc.on("user-published", async (remoteUser: RemoteAgoraUser, mediaType: "audio" | "video") => {
          try {
            await rtc?.subscribe(remoteUser, mediaType);
            if (mediaType === "video" && remoteUser.videoTrack && remoteVideoRef.current) {
              remoteUser.videoTrack.play(remoteVideoRef.current);
              setRemotePresent(true);
            }
            if (mediaType === "audio" && remoteUser.audioTrack) {
              remoteUser.audioTrack.play();
              setRemotePresent(true);
            }
          } catch {
            setCallError("A participant's stream could not be opened. Check your connection and try again.");
          }
        });
        rtc.on("user-unpublished", (_remoteUser: RemoteAgoraUser, mediaType: "audio" | "video") => {
          if (mediaType === "video") setRemotePresent(false);
        });
        rtc.on("user-left", () => setRemotePresent(false));
        rtc.on("connection-state-change", (currentState: string) => {
          if (currentState === "CONNECTED") setCallStatus("Connected");
          if (currentState === "RECONNECTING") setCallStatus("Reconnecting…");
          if (currentState === "DISCONNECTED") setCallStatus("Disconnected");
        });
        rtc.on("token-privilege-will-expire", async () => {
          try {
            const renewed = await client.functions.invoke("agora-token", { body: { bookingId: booking.id } });
            if (renewed.error || !renewed.data?.token) throw renewed.error ?? new Error("Token renewal failed");
            await rtc?.renewToken(renewed.data.token);
          } catch {
            setCallError("Your live lesson token could not be renewed. Please leave and rejoin.");
          }
        });

        await rtc.join(data.appId, data.channel, data.token, data.uid);
        if (disposed) return;

        audioTrack = await AgoraRTC.createMicrophoneAudioTrack();
        try { videoTrack = await AgoraRTC.createCameraVideoTrack(); }
        catch {
          setCameraEnabled(false);
          setCallStatus("Connected with audio. Camera is unavailable or permission was denied.");
        }
        localTracksRef.current = { audio: audioTrack, video: videoTrack };
        await rtc.publish(videoTrack ? [audioTrack, videoTrack] : [audioTrack]);
        if (videoTrack && localVideoRef.current) videoTrack.play(localVideoRef.current);
        if (videoTrack) setCallStatus("Connected");
      } catch (err) {
        if (!disposed) { setCallStatus("Unable to connect"); setCallError(errorMessage(err)); }
      }
    };

    void connect();
    return () => {
      disposed = true;
      const tracks = localTracksRef.current;
      if (tracks) {
        tracks.audio?.stop?.(); tracks.audio?.close?.();
        tracks.video?.stop?.(); tracks.video?.close?.();
        localTracksRef.current = null;
      } else {
        try { audioTrack?.stop?.(); audioTrack?.close?.(); } catch { /* already closed */ }
        try { videoTrack?.stop?.(); videoTrack?.close?.(); } catch { /* already closed */ }
      }
      if (rtc) void rtc.leave().catch(() => undefined);
    };
  }, [client, booking.id]);

  const toggleMic = async () => {
    const track = localTracksRef.current?.audio;
    if (!track) return;
    const next = !micEnabled;
    await track.setEnabled(next);
    setMicEnabled(next);
  };
  const toggleCamera = async () => {
    const track = localTracksRef.current?.video;
    if (!track) return;
    const next = !cameraEnabled;
    await track.setEnabled(next);
    setCameraEnabled(next);
  };
  const leaveCall = async () => {
    if (!client) { onClose(); return; }
    setFinishing(true);
    const { error } = await client.rpc("leave_live_lesson", { p_booking_id: booking.id });
    setFinishing(false);
    if (error) { setCallError(error.message); return; }
    onClose();
  };

  const finishLesson = async () => {
    if (!client || !isTeacher) return;
    setFinishing(true); setCallError("");
    const { error } = await client.rpc("complete_live_lesson", { p_booking_id: booking.id });
    setFinishing(false);
    if (error) { setCallError(error.message); return; }
    onClose();
  };

  return (
    <div className="live-call-room">
      <header className="live-call-header">
        <button type="button" className="live-back-button" onClick={() => void leaveCall()} disabled={finishing}><ArrowLeft size={17}/> Back to lessons</button>
        <div><span className="eyebrow">SECURE LIVE CLASSROOM</span><h2>{sessionTitle}</h2></div>
        <span className="live-call-status"><span/> {callStatus}</span>
      </header>
      {callError && <div className="live-notice error"><AlertCircle size={18}/>{callError}</div>}
      <div className="live-call-stage">
        <div className="live-remote-stage">
          <div ref={remoteVideoRef} className="live-remote-video"/>
          {!remotePresent && <div className="live-stage-placeholder"><UserRound size={44}/><b>Waiting for the other participant</b><span>They can join when the lesson begins.</span></div>}
        </div>
        <div className="live-local-stage">
          <div ref={localVideoRef} className="live-local-video"/>
          {!cameraEnabled && <div className="live-local-camera-off"><CameraOff size={22}/><span>Camera off</span></div>}
          <small>You</small>
        </div>
      </div>
      <div className="live-call-controls">
        <button type="button" className={micEnabled ? "live-control-button" : "live-control-button off"} onClick={() => void toggleMic()} aria-label={micEnabled ? "Mute microphone" : "Unmute microphone"}>
          <span>{micEnabled ? <Mic/> : <MicOff/>}</span><small>{micEnabled ? "Mute" : "Unmute"}</small>
        </button>
        <button type="button" className={cameraEnabled ? "live-control-button" : "live-control-button off"} onClick={() => void toggleCamera()} disabled={!localTracksRef.current?.video} aria-label={cameraEnabled ? "Turn camera off" : "Turn camera on"}>
          <span>{cameraEnabled ? <Camera/> : <CameraOff/>}</span><small>{cameraEnabled ? "Camera" : "Camera off"}</small>
        </button>
        {isTeacher
          ? <button type="button" className="live-end-button" onClick={() => void finishLesson()} disabled={finishing}><PhoneOff size={19}/>{finishing ? "Finishing…" : "Finish lesson"}</button>
          : <button type="button" className="live-end-button" onClick={() => void leaveCall()} disabled={finishing}><PhoneOff size={19}/> Leave lesson</button>}
      </div>
      <p className="live-call-footnote"><ShieldCheck size={14}/> Only the confirmed teacher and student can receive a joining token for this channel.</p>
    </div>
  );
}
