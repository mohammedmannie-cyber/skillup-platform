import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import {
  CalendarDays, Camera, CameraOff, CheckCircle2, Clock3, Headphones,
  Mic, MicOff, Phone, RefreshCw, ShieldCheck, Video, X
} from "lucide-react";
import "./LiveLessons.css";

type LessonSession = {
  id: string;
  teacher_id: string;
  session_type: "one_to_one" | "group_class" | "workshop";
  title: string;
  description: string;
  scheduled_start: string;
  duration_minutes: number;
  price_cents: number;
  currency: string;
  status: "scheduled" | "booked" | "in_progress" | "completed" | "cancelled";
  max_students: number;
  created_at: string;
};

type LessonBooking = {
  id: string;
  session_id: string;
  teacher_id: string;
  learner_id: string;
  status: "awaiting_payment" | "confirmed" | "cancelled" | "completed" | "no_show";
  payment_status: "not_required" | "pending" | "paid" | "cancelled" | "refund_requested" | "refunded";
  amount_cents: number;
  currency: string;
  payment_reference: string | null;
  refund_reference: string | null;
  teacher_joined_at: string | null;
  learner_joined_at: string | null;
  teacher_left_at: string | null;
  learner_left_at: string | null;
  cancellation_reason: string | null;
  created_at: string;
};

type Props = {
  client: SupabaseClient | null;
  user: User;
  isAdmin: boolean;
  isApprovedTeacher: boolean;
};

const formatMoney = (cents: number, currency: string) =>
  new Intl.NumberFormat(undefined, { style: "currency", currency }).format(cents / 100);

const formatDateTime = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    weekday: "short", month: "short", day: "numeric",
    hour: "numeric", minute: "2-digit"
  });

const localDateTimeInput = (date: Date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
};

const readableError = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Please try again.";

export default function LiveLessons({ client, user, isAdmin, isApprovedTeacher }: Props) {
  const [sessions, setSessions] = useState<LessonSession[]>([]);
  const [bookings, setBookings] = useState<LessonBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startAt, setStartAt] = useState(() => localDateTimeInput(new Date(Date.now() + 24 * 60 * 60 * 1000)));
  const [duration, setDuration] = useState("30");
  const [price, setPrice] = useState("0");
  const [paymentReferences, setPaymentReferences] = useState<Record<string, string>>({});
  const [refundReferences, setRefundReferences] = useState<Record<string, string>>({});
  const [commissionPercent, setCommissionPercent] = useState("");
  const [commissionConfigured, setCommissionConfigured] = useState(false);
  const [activeCallBooking, setActiveCallBooking] = useState<LessonBooking | null>(null);

  const sessionById = useMemo(
    () => new Map(sessions.map(session => [session.id, session])),
    [sessions]
  );
  const visibleSessions = useMemo(
    () => sessions.filter(session =>
      session.status === "scheduled" &&
      new Date(session.scheduled_start).getTime() > Date.now()
    ),
    [sessions]
  );
  const myBookings = useMemo(
    () => bookings.filter(booking =>
      booking.teacher_id === user.id || booking.learner_id === user.id
    ),
    [bookings, user.id]
  );
  const needsPaymentReview = useMemo(
    () => bookings.filter(booking =>
      booking.status === "awaiting_payment" &&
      booking.payment_status === "pending" &&
      Boolean(booking.payment_reference)
    ),
    [bookings]
  );
  const needsRefundReview = useMemo(
    () => bookings.filter(booking =>
      booking.payment_status === "refund_requested"
    ),
    [bookings]
  );

  const refresh = async () => {
    if (!client) {
      setNotice("SKILLUP's account service is not configured.");
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [sessionResult, bookingResult] = await Promise.all([
        client.from("live_lesson_sessions")
          .select("*")
          .in("status", ["scheduled", "booked", "in_progress"])
          .order("scheduled_start", { ascending: true })
          .limit(100),
        client.from("live_lesson_bookings")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100),
      ]);
      if (sessionResult.error) throw sessionResult.error;
      if (bookingResult.error) throw bookingResult.error;
      setSessions((sessionResult.data ?? []) as LessonSession[]);
      setBookings((bookingResult.data ?? []) as LessonBooking[]);

      if (isAdmin) {
        const { data, error } = await client.from("live_lesson_settings")
          .select("platform_commission_bps")
          .eq("id", true)
          .maybeSingle();
        if (error) throw error;
        const bps = data?.platform_commission_bps;
        setCommissionConfigured(bps !== null && bps !== undefined);
        setCommissionPercent(bps === null || bps === undefined ? "" : String(Number(bps) / 100));
      }
    } catch (error) {
      setNotice(readableError(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void refresh(); }, [client, user.id, isAdmin]);

  const scheduleLesson = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!client || !isApprovedTeacher) return;
    const start = new Date(startAt);
    const priceValue = Number(price);
    const durationValue = Number(duration);
    if (!Number.isFinite(start.getTime()) || start.getTime() < Date.now() + 15 * 60 * 1000) {
      setNotice("Choose a start time at least 15 minutes in the future.");
      return;
    }
    if (!Number.isFinite(priceValue) || priceValue < 0 || priceValue > 100000) {
      setNotice("Enter a lesson price from $0 to $100,000.");
      return;
    }
    if (!Number.isInteger(durationValue) || durationValue < 15 || durationValue > 180) {
      setNotice("Lesson duration must be between 15 and 180 minutes.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const { error } = await client.from("live_lesson_sessions").insert({
        teacher_id: user.id,
        session_type: "one_to_one",
        title: title.trim(),
        description: description.trim(),
        scheduled_start: start.toISOString(),
        duration_minutes: durationValue,
        price_cents: Math.round(priceValue * 100),
        currency: "USD",
        status: "scheduled",
        max_students: 1,
      });
      if (error) throw error;
      setTitle("");
      setDescription("");
      setPrice("0");
      setNotice("Your one-to-one lesson is now listed for booking.");
      await refresh();
    } catch (error) {
      setNotice(readableError(error));
    } finally {
      setBusy(false);
    }
  };

  const bookLesson = async (session: LessonSession) => {
    if (!client) return;
    setBusy(true);
    setNotice("");
    try {
      const { data, error } = await client.rpc("book_live_lesson", { p_session_id: session.id });
      if (error) throw error;
      const booking = data as LessonBooking;
      setNotice(booking.payment_status === "not_required"
        ? "Your free lesson is confirmed. You can join during its joining window."
        : "Booking created. Submit your payment reference after paying the teacher through the agreed method.");
      await refresh();
    } catch (error) {
      setNotice(readableError(error));
    } finally {
      setBusy(false);
    }
  };

  const submitPaymentReference = async (booking: LessonBooking) => {
    if (!client) return;
    const reference = (paymentReferences[booking.id] ?? "").trim();
    if (reference.length < 3) {
      setNotice("Enter the payment reference you received from your payment provider.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await client.rpc("submit_live_lesson_payment_reference", {
        p_booking_id: booking.id,
        p_payment_reference: reference,
      });
      if (error) throw error;
      setNotice("Payment reference submitted. The SKILLUP admin team must verify receipt before the lesson is confirmed.");
      await refresh();
    } catch (error) {
      setNotice(readableError(error));
    } finally {
      setBusy(false);
    }
  };

  const cancelBooking = async (booking: LessonBooking) => {
    if (!client || !window.confirm("Cancel this lesson booking? A completed external payment will require a separate refund review.")) return;
    setBusy(true);
    try {
      const { error } = await client.rpc("cancel_live_lesson_booking", {
        p_booking_id: booking.id,
        p_reason: "Cancelled by participant",
      });
      if (error) throw error;
      setNotice("Booking cancelled. Any paid amount has been sent to the refund-review queue; no refund is assumed to have been paid.");
      await refresh();
    } catch (error) {
      setNotice(readableError(error));
    } finally {
      setBusy(false);
    }
  };

  const cancelSession = async (session: LessonSession) => {
    if (!client || !window.confirm("Cancel this unbooked lesson?")) return;
    setBusy(true);
    try {
      const { error } = await client.rpc("cancel_live_lesson_session", { p_session_id: session.id });
      if (error) throw error;
      setNotice("Lesson cancelled.");
      await refresh();
    } catch (error) {
      setNotice(readableError(error));
    } finally {
      setBusy(false);
    }
  };

  const confirmPayment = async (booking: LessonBooking) => {
    if (!client || !window.confirm("Confirm that you independently checked and received this payment?")) return;
    setBusy(true);
    try {
      const { error } = await client.rpc("admin_confirm_live_lesson_payment", { p_booking_id: booking.id });
      if (error) throw error;
      setNotice("Payment verified and booking confirmed. Teacher/platform ledger entries were recorded by the database.");
      await refresh();
    } catch (error) {
      setNotice(readableError(error));
    } finally {
      setBusy(false);
    }
  };

  const resolveRefund = async (booking: LessonBooking) => {
    if (!client) return;
    const reference = (refundReferences[booking.id] ?? "").trim();
    if (reference.length < 3) {
      setNotice("Enter the external refund transaction reference after the refund is genuinely completed.");
      return;
    }
    if (!window.confirm("Confirm that the external refund has actually been sent and verified?")) return;
    setBusy(true);
    try {
      const { error } = await client.rpc("admin_resolve_live_lesson_refund", {
        p_booking_id: booking.id,
        p_refund_reference: reference,
      });
      if (error) throw error;
      setNotice("Refund recorded. The database created the appropriate wallet reversal entries.");
      await refresh();
    } catch (error) {
      setNotice(readableError(error));
    } finally {
      setBusy(false);
    }
  };

  const saveCommission = async () => {
    if (!client) return;
    const percent = commissionPercent.trim() === "" ? null : Number(commissionPercent);
    if (percent !== null && (!Number.isFinite(percent) || percent < 0 || percent > 100)) {
      setNotice("Enter a platform commission between 0% and 100%, or leave it blank until approved.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await client.rpc("admin_set_live_lesson_commission", {
        p_platform_commission_bps: percent === null ? null : Math.round(percent * 100),
      });
      if (error) throw error;
      setNotice("Live-session commission setting saved. It remains separate from the 80/20 course commission.");
      await refresh();
    } catch (error) {
      setNotice(readableError(error));
    } finally {
      setBusy(false);
    }
  };

  const completeLesson = async (booking: LessonBooking) => {
    if (!client) return;
    if (!window.confirm("Mark this live lesson as completed?")) return;
    setBusy(true);
    try {
      const { error } = await client.rpc("complete_live_lesson", { p_booking_id: booking.id });
      if (error) throw error;
      setNotice("Lesson marked as completed.");
      await refresh();
    } catch (error) {
      setNotice(readableError(error));
    } finally {
      setBusy(false);
    }
  };

  if (!client) {
    return <section className="live-page"><div className="live-empty"><ShieldCheck/><h2>Live lessons need an account connection</h2><p>Sign in to SKILLUP and check the Supabase connection before booking a live session.</p></div></section>;
  }

  return (
    <section className="live-page">
      <div className="live-heading">
        <div>
          <span className="eyebrow">LEARN TOGETHER, IN REAL TIME</span>
          <h1>Live <em>Lessons</em></h1>
          <p>Book a private lesson with an approved SKILLUP teacher and meet face to face.</p>
        </div>
        <div className="live-heading-icon"><Video size={30}/></div>
      </div>

      {notice && <div className="live-notice" role="status">{notice}</div>}

      {isApprovedTeacher && (
        <section className="live-panel">
          <div className="live-section-title">
            <div><span className="eyebrow">TEACHER STUDIO</span><h2>Offer a one-to-one lesson</h2></div>
            <span className="live-pill"><CheckCircle2 size={14}/> Approved teacher</span>
          </div>
          <form className="live-schedule-form" onSubmit={scheduleLesson}>
            <label>Lesson title
              <input value={title} onChange={event => setTitle(event.target.value)} minLength={4} maxLength={120} placeholder="For example: Beginner English conversation" required/>
            </label>
            <label>What will the student learn?
              <textarea value={description} onChange={event => setDescription(event.target.value)} maxLength={2000} rows={3} placeholder="Briefly explain what the student will practise."/>
            </label>
            <div className="live-form-grid">
              <label>Start time
                <input type="datetime-local" value={startAt} onChange={event => setStartAt(event.target.value)} required/>
              </label>
              <label>Duration
                <select value={duration} onChange={event => setDuration(event.target.value)}>
                  <option value="15">15 minutes</option><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">1 hour</option><option value="90">90 minutes</option><option value="120">2 hours</option><option value="180">3 hours</option>
                </select>
              </label>
              <label>Price in USD
                <input type="number" min="0" max="100000" step="0.01" value={price} onChange={event => setPrice(event.target.value)} required/>
              </label>
            </div>
            <p className="live-footnote">Free lessons are confirmed immediately. Paid lessons remain pending until the payment reference is checked by an administrator. No payment gateway or automatic payout is connected yet.</p>
            <button className="live-primary" disabled={busy} type="submit"><CalendarDays size={17}/> Publish lesson time</button>
          </form>
        </section>
      )}

      {isAdmin && (
        <section className="live-panel live-admin-panel">
          <div className="live-section-title"><div><span className="eyebrow">ADMIN CONTROL</span><h2>Live-session commission</h2></div><ShieldCheck/></div>
          <p>Choose a separate commission for live sessions. This does not change the 80/20 course commission. Leave blank until the live-session rate is approved.</p>
          <div className="live-commission-row">
            <label>Platform commission (%)<input type="number" min="0" max="100" step="0.01" placeholder="Not configured" value={commissionPercent} onChange={event => setCommissionPercent(event.target.value)}/></label>
            <button className="live-secondary" disabled={busy} onClick={() => void saveCommission()}>Save setting</button>
          </div>
          <p className="live-footnote">{commissionConfigured ? "A live-session commission is configured." : "Paid live bookings cannot be confirmed until a commission setting is approved."}</p>
        </section>
      )}

      <div className="live-section-title live-list-heading">
        <div><span className="eyebrow">DISCOVER</span><h2>Available one-to-one lessons</h2></div>
        <button className="live-refresh" onClick={() => void refresh()} disabled={loading}><RefreshCw size={16}/> Refresh</button>
      </div>

      {loading ? <p className="live-muted">Loading live lesson times…</p> : visibleSessions.length === 0 ? (
        <div className="live-empty"><CalendarDays/><h3>No open lesson times yet</h3><p>Approved teachers will appear here when they publish their availability.</p></div>
      ) : (
        <div className="live-session-grid">
          {visibleSessions.map(session => (
            <article className="live-session-card" key={session.id}>
              <div className="live-card-top"><span className="live-type">ONE-TO-ONE</span><span className={session.price_cents === 0 ? "live-price free" : "live-price"}>{session.price_cents === 0 ? "Free" : formatMoney(session.price_cents, session.currency)}</span></div>
              <h3>{session.title}</h3>
              <p>{session.description || "A private learning session with an approved SKILLUP teacher."}</p>
              <div className="live-session-meta"><span><CalendarDays size={15}/>{formatDateTime(session.scheduled_start)}</span><span><Clock3 size={15}/>{session.duration_minutes} min</span></div>
              {session.teacher_id === user.id ? (
                <button className="live-secondary" disabled={busy} onClick={() => void cancelSession(session)}>Cancel unbooked time</button>
              ) : (
                <button className="live-primary" disabled={busy || isAdmin} onClick={() => void bookLesson(session)}>{session.price_cents === 0 ? "Book free lesson" : "Book this lesson"}</button>
              )}
            </article>
          ))}
        </div>
      )}

      <div className="live-section-title live-list-heading">
        <div><span className="eyebrow">YOUR SESSIONS</span><h2>My bookings</h2></div>
      </div>
      {myBookings.length === 0 ? <p className="live-muted">Your confirmed and pending lesson bookings will appear here.</p> : (
        <div className="live-booking-list">
          {myBookings.map(booking => {
            const session = sessionById.get(booking.session_id);
            const isTeacher = booking.teacher_id === user.id;
            const canJoin = booking.status === "confirmed" && (booking.payment_status === "not_required" || booking.payment_status === "paid");
            return (
              <article className="live-booking-card" key={booking.id}>
                <div className="live-booking-main">
                  <div>
                    <span className="live-type">{isTeacher ? "YOU ARE TEACHING" : "YOU ARE LEARNING"}</span>
                    <h3>{session?.title ?? "SKILLUP live lesson"}</h3>
                    <p>{session ? formatDateTime(session.scheduled_start) + " · " + session.duration_minutes + " minutes" : "Lesson details are not available."}</p>
                    <div className="live-booking-tags">
                      <span className={"live-status " + booking.status}>{booking.status.replace(/_/g, " ")}</span>
                      <span className={"live-status " + booking.payment_status}>{booking.payment_status.replace(/_/g, " ")}</span>
                      <b>{formatMoney(booking.amount_cents, booking.currency)}</b>
                    </div>
                  </div>
                  <div className="live-booking-actions">
                    {canJoin && <button className="live-primary" onClick={() => setActiveCallBooking(booking)}><Video size={16}/> Join lesson</button>}
                    {!isTeacher && booking.status === "awaiting_payment" && booking.payment_status === "pending" && !booking.payment_reference && (
                      <div className="live-payment-form">
                        <label>Payment reference
                          <input value={paymentReferences[booking.id] ?? ""} onChange={event => setPaymentReferences(current => ({...current, [booking.id]: event.target.value}))} maxLength={200} placeholder="Reference from your payment provider"/>
                        </label>
                        <button className="live-secondary" disabled={busy || (paymentReferences[booking.id] ?? "").trim().length < 3} onClick={() => void submitPaymentReference(booking)}>Submit reference</button>
                      </div>
                    )}
                    {(booking.status === "confirmed" || booking.status === "awaiting_payment") && (
                      <button className="live-cancel" disabled={busy} onClick={() => void cancelBooking(booking)}>Cancel booking</button>
                    )}
                    {isTeacher && booking.status === "confirmed" && (
                      <button className="live-secondary" disabled={busy} onClick={() => void completeLesson(booking)}>Mark lesson completed</button>
                    )}
                  </div>
                </div>
                {(booking.teacher_joined_at || booking.learner_joined_at) && (
                  <div className="live-attendance">
                    <span>Attendance</span>
                    <small>Teacher: {booking.teacher_joined_at ? "Joined" : "Not joined"}</small>
                    <small>Student: {booking.learner_joined_at ? "Joined" : "Not joined"}</small>
                  </div>
                )}
                {booking.payment_status === "refund_requested" && <p className="live-refund-note">Refund review pending. This status does not mean money has been returned.</p>}
              </article>
            );
          })}
        </div>
      )}

      {isAdmin && (
        <section className="live-admin-queues">
          <div className="live-section-title live-list-heading"><div><span className="eyebrow">ADMIN REVIEW</span><h2>Payment verification</h2></div></div>
          {needsPaymentReview.length === 0 ? <p className="live-muted">No submitted live-lesson payment references need review.</p> : needsPaymentReview.map(booking => (
            <article className="live-admin-row" key={booking.id}>
              <div><b>{formatMoney(booking.amount_cents, booking.currency)} · Booking {booking.id.slice(0, 8)}</b><small>Payment reference: {booking.payment_reference}</small></div>
              <button className="live-primary" disabled={busy || !commissionConfigured} onClick={() => void confirmPayment(booking)}>Verify payment</button>
              {!commissionConfigured && <small>Set the live-session commission before confirming.</small>}
            </article>
          ))}
          <div className="live-section-title live-list-heading"><div><h2>Refund review</h2></div></div>
          {needsRefundReview.length === 0 ? <p className="live-muted">No refunds are waiting for verification.</p> : needsRefundReview.map(booking => (
            <article className="live-admin-row" key={booking.id}>
              <div><b>{formatMoney(booking.amount_cents, booking.currency)} · Booking {booking.id.slice(0, 8)}</b><small>Enter the external refund reference only after completing the refund.</small></div>
              <div className="live-payment-form">
                <label>Refund reference<input value={refundReferences[booking.id] ?? ""} onChange={event => setRefundReferences(current => ({...current, [booking.id]: event.target.value}))} maxLength={200} placeholder="Completed refund reference"/></label>
                <button className="live-secondary" disabled={busy || (refundReferences[booking.id] ?? "").trim().length < 3} onClick={() => void resolveRefund(booking)}>Record verified refund</button>
              </div>
            </article>
          ))}
        </section>
      )}

      <div className="live-next-phase">
        <b>Coming next</b>
        <span>Group classrooms and public workshops will be added after one-to-one lessons are tested successfully.</span>
      </div>

      {activeCallBooking && (
        <AgoraCallRoom
          client={client}
          booking={activeCallBooking}
          session={sessionById.get(activeCallBooking.session_id) ?? null}
          onClose={() => { setActiveCallBooking(null); void refresh(); }}
        />
      )}
    </section>
  );
}

function AgoraCallRoom({ client, booking, session, onClose }: {
  client: SupabaseClient;
  booking: LessonBooking;
  session: LessonSession | null;
  onClose: () => void;
}) {
  const [joining, setJoining] = useState(false);
  const [joined, setJoined] = useState(false);
  const [message, setMessage] = useState("Join when your scheduled lesson is within its 15-minute early-access window.");
  const [error, setError] = useState("");
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [cameraAvailable, setCameraAvailable] = useState(true);
  const [remotePresent, setRemotePresent] = useState(false);
  const localVideoRef = useRef<HTMLDivElement | null>(null);
  const remoteVideoRef = useRef<HTMLDivElement | null>(null);
  const localVideoTrackRef = useRef<any>(null);
  const remoteVideoTrackRef = useRef<any>(null);
  const rtcRef = useRef<any>(null);
  const tracksRef = useRef<any[]>([]);
  const cleanupRef = useRef<(() => Promise<void>) | null>(null);
  const hasJoinedRef = useRef(false);

  useEffect(() => {
    return () => { void cleanupRef.current?.(); };
  }, []);

  // The video tiles are rendered only after the RTC join succeeds. Attach tracks
  // after React mounts those elements, rather than trying to play into null refs.
  useEffect(() => {
    if (!joined) return;
    if (localVideoRef.current && localVideoTrackRef.current) {
      localVideoTrackRef.current.play(localVideoRef.current);
    }
    if (remoteVideoRef.current && remoteVideoTrackRef.current) {
      remoteVideoTrackRef.current.play(remoteVideoRef.current);
    }
  }, [joined]);

  const joinCall = async () => {
    setJoining(true);
    setError("");
    setMessage("Requesting secure lesson access…");
    try {
      const AgoraRTC = (await import("agora-rtc-sdk-ng")).default;
      const microphone = await AgoraRTC.createMicrophoneAudioTrack();
      tracksRef.current = [microphone];
      setMessage("Preparing your camera…");
      let camera: any = null;
      try {
        camera = await AgoraRTC.createCameraVideoTrack();
        tracksRef.current.push(camera);
        localVideoTrackRef.current = camera;
        setCameraAvailable(true);
      } catch {
        setCameraAvailable(false);
      }

      const { data, error: tokenError } = await client.functions.invoke("agora-token", {
        body: { bookingId: booking.id },
      });
      if (tokenError) throw tokenError;
      if (!data?.appId || !data?.channel || !data?.token || !data?.uid) {
        throw new Error(data?.error || "The secure live lesson service did not return a valid access token.");
      }

      const rtc = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
      rtcRef.current = rtc;
      cleanupRef.current = async () => {
        const activeRtc = rtcRef.current;
        rtcRef.current = null;
        const tracks = tracksRef.current;
        tracksRef.current = [];
        try { if (activeRtc) await activeRtc.unpublish(tracks); } catch { /* already unpublished */ }
        tracks.forEach(track => {
          try { track.stop(); } catch { /* already stopped */ }
          try { track.close(); } catch { /* already closed */ }
        });
        localVideoTrackRef.current = null;
        remoteVideoTrackRef.current = null;
        try { if (activeRtc) await activeRtc.leave(); } catch { /* already left */ }
      };

      rtc.on("user-published", async (remoteUser: any, mediaType: "audio" | "video") => {
        await rtc.subscribe(remoteUser, mediaType);
        if (mediaType === "audio") remoteUser.audioTrack?.play();
        if (mediaType === "video") {
          remoteVideoTrackRef.current = remoteUser.videoTrack;
          setRemotePresent(true);
          if (remoteVideoRef.current && remoteVideoTrackRef.current) {
            remoteVideoTrackRef.current.play(remoteVideoRef.current);
          }
        }
      });
      rtc.on("user-unpublished", (remoteUser: any, mediaType: "audio" | "video") => {
        if (mediaType === "video") {
          try { remoteUser.videoTrack?.stop(); } catch { /* no active video */ }
          remoteVideoTrackRef.current = null;
          setRemotePresent(false);
        }
      });
      rtc.on("user-left", () => {
        try { remoteVideoTrackRef.current?.stop(); } catch { /* no active remote video */ }
        remoteVideoTrackRef.current = null;
        setRemotePresent(false);
      });
      rtc.on("token-privilege-will-expire", async () => {
        try {
          const refreshed = await client.functions.invoke("agora-token", { body: { bookingId: booking.id } });
          if (!refreshed.error && refreshed.data?.token) await rtc.renewToken(refreshed.data.token);
        } catch { /* the active token remains valid until its expiry */ }
      });

      setMessage("Connecting to the private lesson…");
      await rtc.join(data.appId, data.channel, data.token, data.uid);
      await rtc.publish(camera ? [microphone, camera] : [microphone]);
      hasJoinedRef.current = true;
      setJoined(true);
      setMessage(camera ? "You are connected. Waiting for the other participant…" : "You are connected with audio. Camera permission or device is unavailable.");
    } catch (joinError) {
      const failure = readableError(joinError);
      setError(failure);
      setMessage("");
      try { await cleanupRef.current?.(); } catch { /* no active connection */ }
      tracksRef.current.forEach(track => {
        try { track.stop(); track.close(); } catch { /* already closed */ }
      });
      tracksRef.current = [];
    } finally {
      setJoining(false);
    }
  };

  const leaveCall = async () => {
    setJoining(true);
    try {
      await cleanupRef.current?.();
      if (hasJoinedRef.current) {
        const { error: leaveError } = await client.rpc("leave_live_lesson", { p_booking_id: booking.id });
        if (leaveError) setError(leaveError.message);
      }
    } finally {
      hasJoinedRef.current = false;
      onClose();
    }
  };

  const toggleMic = async () => {
    const track = tracksRef.current.find(item => item.trackMediaType === "audio");
    if (!track) return;
    const next = !micEnabled;
    await track.setEnabled(next);
    setMicEnabled(next);
  };

  const toggleCamera = async () => {
    const track = tracksRef.current.find(item => item.trackMediaType === "video");
    if (!track) return;
    const next = !cameraEnabled;
    await track.setEnabled(next);
    setCameraEnabled(next);
  };

  return (
    <div className="live-call-backdrop" role="presentation">
      <section className="live-call-modal" role="dialog" aria-modal="true" aria-label="SKILLUP live lesson">
        <header className="live-call-header">
          <div><span className="eyebrow">PRIVATE SKILLUP CLASSROOM</span><h2>{session?.title ?? "Live lesson"}</h2></div>
          <button className="live-call-close" onClick={() => void leaveCall()} aria-label="Close live lesson"><X/></button>
        </header>
        {!joined ? (
          <div className="live-call-preflight">
            <div className="live-call-mark"><Video size={34}/></div>
            <h3>Ready to join your lesson?</h3>
            <p>{message}</p>
            <ul><li>Allow microphone access so you can speak.</li><li>Allow camera access for face-to-face teaching. You can continue audio-only if no camera is available.</li><li>Only the teacher and confirmed student can receive a lesson token.</li></ul>
            {error && <div className="live-call-error" role="alert">{error}</div>}
            <button className="live-primary" disabled={joining} onClick={() => void joinCall()}><Video size={17}/>{joining ? "Connecting…" : "Join secure classroom"}</button>
            <button className="live-secondary" disabled={joining} onClick={onClose}>Not now</button>
          </div>
        ) : (
          <>
            <div className="live-video-grid">
              <div className="live-video-tile live-remote-video"><div ref={remoteVideoRef} className="live-video-stage"/>{!remotePresent && <span className="live-video-placeholder"><Headphones size={30}/>Waiting for the other participant…</span>}<small>Teacher / Student</small></div>
              <div className="live-video-tile live-local-video"><div ref={localVideoRef} className="live-video-stage"/><small>You</small></div>
            </div>
            <p className="live-call-status"><span className="live-live-dot"/> {message}</p>
            <div className="live-call-controls">
              <button className={micEnabled ? "live-control" : "live-control muted"} onClick={() => void toggleMic()} aria-label={micEnabled ? "Mute microphone" : "Turn microphone on"}>{micEnabled ? <Mic/> : <MicOff/>}</button>
              <button className={cameraEnabled ? "live-control" : "live-control muted"} disabled={!cameraAvailable} onClick={() => void toggleCamera()} aria-label={cameraEnabled ? "Turn camera off" : "Turn camera on"}>{cameraEnabled ? <Camera/> : <CameraOff/>}</button>
              <button className="live-control end-call" onClick={() => void leaveCall()} aria-label="Leave lesson"><Phone/></button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
