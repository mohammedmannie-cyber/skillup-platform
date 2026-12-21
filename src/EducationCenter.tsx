import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import {
  Award, BookOpen, CheckCircle2, ChevronRight, Clock3,
  GraduationCap, LockKeyhole, Plus, RefreshCw, ShieldCheck, Wallet, XCircle
} from "lucide-react";

type Mode = "catalogue" | "studio" | "learning" | "admin" | "wallet";
type Props = {
  mode: Mode;
  client: SupabaseClient | null;
  user: User;
  isAdmin: boolean;
  isApprovedTeacher: boolean;
  onNavigate: (tab: "Home" | "Explore" | "Create" | "Learn" | "Profile" | "Admin") => void;
};
type Course = {
  id: string;
  teacher_id: string;
  title: string;
  description: string;
  category: string;
  level: "beginner" | "intermediate" | "advanced";
  language: string;
  price_cents: number;
  currency: string;
  status: "draft" | "pending_review" | "published" | "rejected" | "archived";
  review_note: string | null;
  created_at: string;
};
type Lesson = {
  id: string;
  course_id: string;
  teacher_id: string;
  title: string;
  content: string;
  video_url: string | null;
  is_preview: boolean;
  position: number;
  duration_minutes: number;
};
type CourseOrder = {
  id: string;
  learner_id: string;
  course_id: string;
  amount_cents: number;
  currency: string;
  status: "awaiting_payment_setup" | "pending_payment" | "paid" | "failed" | "refunded";
  payment_reference: string | null;
  admin_note: string | null;
  created_at: string;
};
type Enrollment = {
  id: string;
  learner_id: string;
  course_id: string;
  order_id: string | null;
  status: "active" | "completed" | "refunded";
  enrolled_at: string;
};
type Certificate = {
  id: string;
  course_id: string;
  certificate_code: string;
  issued_at: string;
};
type LedgerEntry = {
  id: string;
  account_type: "teacher" | "platform";
  entry_type: "course_sale_credit" | "live_lesson_sale_credit" | "withdrawal_debit" | "refund_reversal";
  amount_cents: number;
  currency: string;
  description: string;
  created_at: string;
};
type Withdrawal = {
  id: string;
  teacher_id: string;
  amount_cents: number;
  currency: string;
  payout_method: "mobile_money" | "bank_transfer";
  payout_details: string;
  status: "pending" | "approved" | "rejected" | "paid";
  payout_reference: string | null;
  admin_note: string | null;
  created_at: string;
};
type TeacherApplication = {
  id: string;
  user_id: string;
  expertise: string;
  experience: string;
  motivation: string;
  portfolio_url: string | null;
  status: "pending" | "approved" | "rejected";
  review_note: string | null;
  created_at: string;
};

const formatMoney = (cents: number, currency = "USD") =>
  new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
const formatDate = (value: string) => new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
const messageOf = (error: unknown) => error instanceof Error ? error.message : "Something went wrong. Please try again.";

export default function EducationCenter({ mode, client, user, isAdmin, isApprovedTeacher, onNavigate }: Props) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [courses, setCourses] = useState<Course[]>([]);
  const [orders, setOrders] = useState<CourseOrder[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [completedLessonIds, setCompletedLessonIds] = useState<string[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [courseTitle, setCourseTitle] = useState("");
  const [courseDescription, setCourseDescription] = useState("");
  const [courseCategory, setCourseCategory] = useState("Business");
  const [courseLevel, setCourseLevel] = useState<Course["level"]>("beginner");
  const [courseLanguage, setCourseLanguage] = useState("English");
  const [coursePrice, setCoursePrice] = useState("10");
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonContent, setLessonContent] = useState("");
  const [lessonVideoUrl, setLessonVideoUrl] = useState("");
  const [lessonPreview, setLessonPreview] = useState(false);
  const [teacherNotes, setTeacherNotes] = useState<Record<string, string>>({});
  const [courseNotes, setCourseNotes] = useState<Record<string, string>>({});
  const [paymentRefs, setPaymentRefs] = useState<Record<string, string>>({});
  const [payoutRefs, setPayoutRefs] = useState<Record<string, string>>({});
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawMethod, setWithdrawMethod] = useState<"mobile_money" | "bank_transfer">("mobile_money");
  const [withdrawDetails, setWithdrawDetails] = useState("");

  const enrolledCourseIds = useMemo(() => new Set(enrollments.filter(row => row.status === "active").map(row => row.course_id)), [enrollments]);
  const myCourses = useMemo(() => courses.filter(course => course.teacher_id === user.id), [courses, user.id]);
  const publishedCourses = useMemo(() => courses.filter(course => course.status === "published"), [courses]);
  const categories = useMemo(() => ["All", ...Array.from(new Set(publishedCourses.map(course => course.category))).sort()], [publishedCourses]);
  const filteredCourses = useMemo(() => publishedCourses.filter(course =>
    (category === "All" || course.category === category) &&
    (course.title + " " + course.description + " " + course.category + " " + course.language).toLowerCase().includes(search.toLowerCase())
  ), [publishedCourses, category, search]);
  const availableBalance = useMemo(() => ledger
    .filter(entry => entry.account_type === "teacher" && entry.currency === "USD")
    .reduce((total, entry) => total + entry.amount_cents, 0), [ledger]);
  const reservedBalance = useMemo(() => withdrawals
    .filter(row => row.currency === "USD" && (row.status === "pending" || row.status === "approved"))
    .reduce((total, row) => total + row.amount_cents, 0), [withdrawals]);
  const spendableBalance = Math.max(0, availableBalance - reservedBalance);

  const refreshData = async () => {
    if (!client) {
      setNotice("SKILLUP's database is not configured.");
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const ordersQuery = isAdmin
        ? client.from("course_orders").select("*").order("created_at", { ascending: false }).limit(100)
        : client.from("course_orders").select("*").eq("learner_id", user.id).order("created_at", { ascending: false }).limit(100);
      const withdrawalsQuery = isAdmin
        ? client.from("withdrawal_requests").select("*").order("created_at", { ascending: false }).limit(100)
        : client.from("withdrawal_requests").select("*").eq("teacher_id", user.id).order("created_at", { ascending: false }).limit(100);
      const [courseResult, orderResult, enrollmentResult, certificateResult, ledgerResult, withdrawalResult] = await Promise.all([
        client.from("courses").select("*").order("created_at", { ascending: false }).limit(100),
        ordersQuery,
        client.from("enrollments").select("*").eq("learner_id", user.id).order("enrolled_at", { ascending: false }).limit(100),
        client.from("certificates").select("*").eq("learner_id", user.id).order("issued_at", { ascending: false }).limit(100),
        client.from("wallet_ledger").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100),
        withdrawalsQuery,
      ]);
      const firstError = courseResult.error || orderResult.error || enrollmentResult.error || certificateResult.error || ledgerResult.error || withdrawalResult.error;
      if (firstError) throw firstError;

      setCourses((courseResult.data ?? []) as Course[]);
      setOrders((orderResult.data ?? []) as CourseOrder[]);
      setEnrollments((enrollmentResult.data ?? []) as Enrollment[]);
      setCertificates((certificateResult.data ?? []) as Certificate[]);
      setLedger((ledgerResult.data ?? []) as LedgerEntry[]);
      setWithdrawals((withdrawalResult.data ?? []) as Withdrawal[]);
    } catch (error) {
      setNotice(messageOf(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void refreshData(); }, [client, user.id, mode]);

  useEffect(() => {
    if (!selectedCourse || !client) {
      setLessons([]);
      setCompletedLessonIds([]);
      return;
    }
    let active = true;
    const loadLessons = async () => {
      const [lessonResult, progressResult] = await Promise.all([
        client.from("course_lessons").select("*").eq("course_id", selectedCourse.id).order("position", { ascending: true }),
        client.from("lesson_progress").select("lesson_id").eq("learner_id", user.id),
      ]);
      if (!active) return;
      if (lessonResult.error) setNotice(lessonResult.error.message);
      else setLessons((lessonResult.data ?? []) as Lesson[]);
      if (progressResult.error) setNotice(progressResult.error.message);
      else setCompletedLessonIds((progressResult.data ?? []).map(row => row.lesson_id as string));
    };
    void loadLessons();
    return () => { active = false; };
  }, [client, selectedCourse?.id, user.id, enrollments]);

  const createCourse = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!client || (!isApprovedTeacher && !isAdmin)) return;
    const price = Number(coursePrice);
    if (!Number.isFinite(price) || price < 0 || price > 100000) {
      setNotice("Enter a course price between $0 and $100,000.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const { data, error } = await client.from("courses").insert({
        teacher_id: user.id,
        title: courseTitle.trim(),
        description: courseDescription.trim(),
        category: courseCategory,
        level: courseLevel,
        language: courseLanguage.trim() || "English",
        price_cents: Math.round(price * 100),
        currency: "USD",
        status: "draft",
      }).select("*").single();
      if (error) throw error;
      setCourseTitle("");
      setCourseDescription("");
      setCoursePrice("10");
      await refreshData();
      setSelectedCourse(data as Course);
      setNotice("Course draft created. Add lessons before submitting it for review.");
    } catch (error) {
      setNotice(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const addLesson = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!client || !selectedCourse || selectedCourse.teacher_id !== user.id) return;
    if (!lessonContent.trim() && !lessonVideoUrl.trim()) {
      setNotice("Add lesson text or a secure video URL.");
      return;
    }
    if (lessonVideoUrl.trim() && !/^https:\/\//i.test(lessonVideoUrl.trim())) {
      setNotice("Lesson video links must start with https://.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const { error } = await client.from("course_lessons").insert({
        course_id: selectedCourse.id,
        teacher_id: user.id,
        title: lessonTitle.trim(),
        content: lessonContent.trim(),
        video_url: lessonVideoUrl.trim() || null,
        is_preview: lessonPreview,
        position: lessons.length + 1,
        duration_minutes: 0,
      });
      if (error) throw error;
      setLessonTitle("");
      setLessonContent("");
      setLessonVideoUrl("");
      setLessonPreview(false);
      const { data, error: loadError } = await client.from("course_lessons").select("*").eq("course_id", selectedCourse.id).order("position");
      if (loadError) throw loadError;
      setLessons((data ?? []) as Lesson[]);
      setNotice("Lesson added to your course.");
    } catch (error) {
      setNotice(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const submitCourseForReview = async (course: Course) => {
    if (!client) return;
    const { data, error } = await client.from("course_lessons").select("id").eq("course_id", course.id);
    if (error) { setNotice(error.message); return; }
    if (!data || data.length === 0) { setNotice("Add at least one lesson before submitting this course."); return; }
    setBusy(true);
    const result = await client.from("courses").update({ status: "pending_review" }).eq("id", course.id).eq("teacher_id", user.id);
    setBusy(false);
    if (result.error) setNotice(result.error.message);
    else { setNotice("Course submitted to the SKILLUP review team."); await refreshData(); }
  };

  const enrollFreeCourse = async (course: Course) => {
    if (!client) return;
    setBusy(true);
    const { error } = await client.from("enrollments").insert({ learner_id: user.id, course_id: course.id, order_id: null, status: "active" });
    setBusy(false);
    if (error && !error.message.toLowerCase().includes("duplicate")) setNotice(error.message);
    else { setNotice("You are enrolled. Open Learn to start the lessons."); await refreshData(); }
  };

  const requestPaidCourse = async (course: Course) => {
    if (!client) return;
    setBusy(true);
    const { error } = await client.from("course_orders").insert({
      learner_id: user.id,
      course_id: course.id,
      amount_cents: course.price_cents,
      currency: course.currency,
      status: "awaiting_payment_setup",
      payment_reference: null,
    });
    setBusy(false);
    if (error && !error.message.toLowerCase().includes("duplicate")) setNotice(error.message);
    else { setNotice("Purchase request recorded. No money was taken: checkout is waiting for a payment provider."); await refreshData(); }
  };

  const completeLesson = async (lesson: Lesson) => {
    if (!client || !selectedCourse || !enrolledCourseIds.has(selectedCourse.id)) return;
    setBusy(true);
    const { error } = await client.from("lesson_progress").upsert(
      { learner_id: user.id, lesson_id: lesson.id },
      { onConflict: "learner_id,lesson_id", ignoreDuplicates: true },
    );
    if (error) {
      setNotice(error.message);
      setBusy(false);
      return;
    }
    const nextIds = completedLessonIds.includes(lesson.id) ? completedLessonIds : [...completedLessonIds, lesson.id];
    setCompletedLessonIds(nextIds);

    if (lessons.length > 0 && lessons.every(item => nextIds.includes(item.id))) {
      const { data: certificate, error: certificateError } = await client
        .from("certificates")
        .select("certificate_code")
        .eq("learner_id", user.id)
        .eq("course_id", selectedCourse.id)
        .maybeSingle();
      if (certificateError) setNotice(certificateError.message);
      else if (certificate) {
        setNotice("Course completed! Your certificate is ready: " + certificate.certificate_code);
        await refreshData();
      } else {
        setNotice("All lessons are complete. Your certificate is being generated.");
      }
    } else {
      setNotice("Lesson marked complete.");
    }
    setBusy(false);
  };

  const requestWithdrawal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!client) return;
    const amount = Number(withdrawAmount);
    if (!Number.isFinite(amount) || amount <= 0) { setNotice("Enter a valid withdrawal amount."); return; }
    const cents = Math.round(amount * 100);
    if (cents > spendableBalance) { setNotice("The amount is higher than your available wallet balance."); return; }
    setBusy(true);
    const { error } = await client.from("withdrawal_requests").insert({
      teacher_id: user.id,
      amount_cents: cents,
      currency: "USD",
      payout_method: withdrawMethod,
      payout_details: withdrawDetails.trim(),
      status: "pending",
    });
    setBusy(false);
    if (error) setNotice(error.message);
    else {
      setWithdrawAmount("");
      setWithdrawDetails("");
      setNotice("Withdrawal request submitted. The team will review and process it manually.");
      await refreshData();
    }
  };

  const reviewTeacher = async (application: TeacherApplication, status: "approved" | "rejected") => {
    if (!client || !isAdmin) return;
    const note = teacherNotes[application.id]?.trim() || null;
    if (status === "rejected" && !note) { setNotice("Add a review reason before rejecting an application."); return; }
    setBusy(true);
    const { error } = await client.from("teacher_applications").update({
      status, review_note: note, reviewed_at: new Date().toISOString(),
    }).eq("id", application.id);
    setBusy(false);
    if (error) setNotice(error.message);
    else { setNotice("Teacher application " + status + "."); await refreshData(); }
  };

  const reviewCourse = async (course: Course, status: "published" | "rejected") => {
    if (!client || !isAdmin) return;
    const note = courseNotes[course.id]?.trim() || null;
    if (status === "rejected" && !note) { setNotice("Add a reason before rejecting this course."); return; }
    setBusy(true);
    const { error } = await client.from("courses").update({
      status,
      review_note: note,
      reviewed_at: new Date().toISOString(),
      published_at: status === "published" ? new Date().toISOString() : null,
    }).eq("id", course.id);
    setBusy(false);
    if (error) setNotice(error.message);
    else { setNotice("Course " + status + "."); await refreshData(); }
  };

  const confirmOrderPayment = async (order: CourseOrder) => {
    if (!client || !isAdmin) return;
    const reference = paymentRefs[order.id]?.trim() || "";
    if (reference.length < 4) { setNotice("Enter the payment reference you verified before unlocking this course."); return; }
    setBusy(true);
    const { error } = await client.from("course_orders").update({
      status: "paid",
      payment_reference: reference,
      admin_note: "Payment reference checked by SKILLUP administrator.",
      reviewed_at: new Date().toISOString(),
    }).eq("id", order.id);
    setBusy(false);
    if (error) setNotice(error.message);
    else { setNotice("Payment recorded. Enrolment and the 80/20 ledger entries were created."); await refreshData(); }
  };

  const updateWithdrawal = async (row: Withdrawal, status: "approved" | "rejected" | "paid") => {
    if (!client || !isAdmin) return;
    const reference = payoutRefs[row.id]?.trim() || "";
    if (status === "paid" && reference.length < 4) { setNotice("Enter the verified transfer reference before marking the withdrawal paid."); return; }
    setBusy(true);
    const { error } = await client.from("withdrawal_requests").update({
      status,
      payout_reference: status === "paid" ? reference : null,
      admin_note: status === "rejected" ? "Withdrawal request declined by administrator." : null,
      reviewed_at: new Date().toISOString(),
    }).eq("id", row.id);
    setBusy(false);
    if (error) setNotice(error.message);
    else { setNotice("Withdrawal request updated."); await refreshData(); }
  };

  if (!client) return <div className="edu-empty"><h2>Database connection unavailable</h2><p>Check the Supabase project settings before using course features.</p></div>;

  if (mode === "admin" && !isAdmin) {
    return <div className="edu-empty"><ShieldCheck size={40}/><h2>Administrator access only</h2><p>This account does not have the trusted administrator role.</p></div>;
  }

  if (mode === "catalogue") {
    return <section className="education-page">
      <div className="edu-heading"><div><span className="eyebrow">SKILLUP COURSE LIBRARY</span><h1>Explore Courses</h1><p>Learn practical skills from approved teachers.</p></div><div className="edu-heading-icon"><GraduationCap size={30}/></div></div>
      <div className="edu-search"><BookOpen size={20}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search courses, teachers and skills…"/></div>
      <div className="edu-filter-row">{categories.map(item => <button key={item} className={category === item ? "active" : ""} onClick={() => setCategory(item)}>{item}</button>)}</div>
      {notice && <div className="edu-notice" role="status">{notice}</div>}
      {loading ? <p className="edu-muted">Loading published courses…</p> : filteredCourses.length === 0 ? (
        <div className="edu-empty"><BookOpen size={38}/><h2>No published courses yet</h2><p>Approved teacher courses will appear here after they pass review.</p><button className="edu-primary" onClick={() => onNavigate("Create")}>Become a teacher</button></div>
      ) : (
        <div className="edu-course-grid">{filteredCourses.map(course => {
          const order = orders.find(row => row.course_id === course.id);
          const enrolled = enrolledCourseIds.has(course.id);
          return <article className="edu-course-card" key={course.id}>
            <div className="edu-course-art"><span>{course.category}</span><BookOpen size={54}/><small>{course.level} · {course.language}</small></div>
            <div className="edu-course-info"><h2>{course.title}</h2><p>{course.description || "A practical SKILLUP course."}</p><small>Teacher account · {course.category}</small>
              <div className="edu-course-bottom"><strong>{course.price_cents === 0 ? "Free" : formatMoney(course.price_cents, course.currency)}</strong>
                <button className="edu-secondary" onClick={() => setSelectedCourse(course)}>Course details</button>
              </div>
              {enrolled && <span className="edu-status success">Enrolled</span>}
              {order?.status === "awaiting_payment_setup" && <span className="edu-status pending">Payment setup pending · no charge taken</span>}
            </div>
          </article>;
        })}</div>
      )}
      {selectedCourse && <div className="edu-modal-backdrop" onClick={() => setSelectedCourse(null)}>
        <section className="edu-modal" role="dialog" aria-modal="true" aria-label="Course details" onClick={event => event.stopPropagation()}>
          <button className="edu-modal-close" onClick={() => setSelectedCourse(null)} aria-label="Close"><XCircle/></button>
          <span className="eyebrow">{selectedCourse.category} · {selectedCourse.level}</span>
          <h2>{selectedCourse.title}</h2><p>{selectedCourse.description}</p>
          <p className="edu-modal-price">{selectedCourse.price_cents === 0 ? "Free" : formatMoney(selectedCourse.price_cents, selectedCourse.currency)}</p>
          <h3>Course outline</h3>
          {lessons.length === 0 ? <p className="edu-muted">Lesson outline is loading or has not been added yet.</p> : <ol className="edu-outline">{lessons.map(lesson => <li key={lesson.id}>{lesson.title}{lesson.is_preview ? <span>Preview</span> : <span>Lesson</span>}</li>)}</ol>}
          {enrolledCourseIds.has(selectedCourse.id) ? <button className="edu-primary" onClick={() => onNavigate("Learn")}>Open my learning centre</button>
            : orders.some(row => row.course_id === selectedCourse.id && row.status === "awaiting_payment_setup") ?
              <div className="edu-info-panel"><b>Purchase request received</b><p>No money has been taken. Checkout will unlock once SKILLUP connects a payment provider.</p></div>
            : selectedCourse.price_cents === 0 ?
              <button className="edu-primary" disabled={busy} onClick={() => void enrollFreeCourse(selectedCourse)}>Enrol for free</button>
            : <button className="edu-primary" disabled={busy} onClick={() => void requestPaidCourse(selectedCourse)}>Request course purchase</button>}
          {selectedCourse.price_cents > 0 && <p className="edu-footnote">Checkout is not live yet. This records interest only; it does not charge your account or unlock the course.</p>}
        </section>
      </div>}
    </section>;
  }

  if (mode === "studio") {
    if (!isApprovedTeacher && !isAdmin) {
      return <section className="edu-studio">
        <div className="edu-studio-heading"><span className="eyebrow">TEACHER STUDIO</span><h2>Create structured courses</h2><p>Course publishing is available after teacher approval or for authorised administrators.</p></div>
        <div className="edu-info-panel"><LockKeyhole size={24}/><b>Teacher approval required</b><p>Submit your teacher application above. An administrator reviews it before you can publish courses.</p></div>
      </section>;
    }
    return <section className="edu-studio">
      <div className="edu-studio-heading"><span className="eyebrow">TEACHER STUDIO</span><h2>Build a course</h2><p>Create a structured course, add lessons, then submit it for SKILLUP review.</p></div>
      <form className="edu-form" onSubmit={createCourse}>
        <label>Course title<input value={courseTitle} onChange={event => setCourseTitle(event.target.value)} maxLength={120} placeholder="What will learners achieve?" required/></label>
        <label>Course description<textarea value={courseDescription} onChange={event => setCourseDescription(event.target.value)} maxLength={5000} rows={4} placeholder="Describe the outcomes, topics and who should take this course."/></label>
        <div className="edu-form-grid">
          <label>Category<select value={courseCategory} onChange={event => setCourseCategory(event.target.value)}>{["Business","Technology","Design","Languages","Construction","Marketing","Life skills","Other"].map(item => <option key={item}>{item}</option>)}</select></label>
          <label>Level<select value={courseLevel} onChange={event => setCourseLevel(event.target.value as Course["level"])}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></label>
          <label>Language<input value={courseLanguage} onChange={event => setCourseLanguage(event.target.value)} maxLength={40} required/></label>
          <label>Price (USD)<input type="number" min="0" max="100000" step="0.01" value={coursePrice} onChange={event => setCoursePrice(event.target.value)} required/><small>Set 0 for a free course.</small></label>
        </div>
        <button className="edu-primary" type="submit" disabled={busy || courseTitle.trim().length < 4}><Plus size={18}/>{busy ? "Creating…" : "Create course draft"}</button>
      </form>
      <div className="edu-section-heading"><h3>Your courses</h3><button className="edu-refresh" onClick={() => void refreshData()}><RefreshCw size={16}/> Refresh</button></div>
      {loading ? <p className="edu-muted">Loading your courses…</p> : myCourses.length === 0 ? <div className="edu-empty compact"><p>Your course studio is empty. Create your first draft above.</p></div> : (
        <div className="edu-owned-course-list">{myCourses.map(course => <article className={"edu-owned-course" + (selectedCourse?.id === course.id ? " selected" : "")} key={course.id}>
          <button className="edu-owned-course-main" onClick={() => setSelectedCourse(course)}><span><b>{course.title}</b><small>{course.category} · {course.price_cents === 0 ? "Free" : formatMoney(course.price_cents, course.currency)}</small></span><span className={"edu-status " + (course.status === "published" ? "success" : course.status === "rejected" ? "danger" : "pending")}>{course.status.replace("_"," ")}</span></button>
          {course.review_note && <p className="edu-review-note">Review note: {course.review_note}</p>}
          {course.status !== "published" && course.status !== "archived" && <button className="edu-secondary" disabled={busy || course.status === "pending_review"} onClick={() => void submitCourseForReview(course)}>{course.status === "pending_review" ? "Awaiting review" : "Submit for review"}</button>}
        </article>)}</div>
      )}
      {selectedCourse && selectedCourse.teacher_id === user.id && (
        <div className="edu-lesson-editor">
          <div><span className="eyebrow">COURSE CONTENT</span><h3>{selectedCourse.title}</h3><p>Add text lessons or a secure video link. Mark one lesson as a free preview if appropriate.</p></div>
          <form className="edu-form" onSubmit={addLesson}>
            <label>Lesson title<input value={lessonTitle} onChange={event => setLessonTitle(event.target.value)} maxLength={140} required placeholder="Lesson 1: Introduction"/></label>
            <label>Lesson text<textarea value={lessonContent} onChange={event => setLessonContent(event.target.value)} rows={5} maxLength={20000} placeholder="Teach the lesson here…"/></label>
            <label>Video URL (optional)<input type="url" value={lessonVideoUrl} onChange={event => setLessonVideoUrl(event.target.value)} placeholder="https://…"/><small>Use a direct HTTPS video link or a trusted hosted lesson URL.</small></label>
            <label className="edu-checkbox"><input type="checkbox" checked={lessonPreview} onChange={event => setLessonPreview(event.target.checked)}/> Allow non-enrolled learners to view this lesson as a free preview.</label>
            <button className="edu-primary" type="submit" disabled={busy || lessonTitle.trim().length < 2}><Plus size={18}/> Add lesson</button>
          </form>
          <ol className="edu-outline">{lessons.map(lesson => <li key={lesson.id}>{lesson.title}{lesson.is_preview && <span>Free preview</span>}</li>)}</ol>
        </div>
      )}
      {notice && <div className="edu-notice" role="status">{notice}</div>}
    </section>;
  }

  if (mode === "learning") {
    const activeEnrollments = enrollments.filter(row => row.status === "active");
    const currentCourseIds = new Set(activeEnrollments.map(row => row.course_id));
    const currentCourse = selectedCourse && currentCourseIds.has(selectedCourse.id) ? selectedCourse : null;
    return <section className="education-page edu-learning-page">
      <div className="edu-heading"><div><span className="eyebrow">YOUR LEARNING JOURNEY</span><h1>My Learning</h1><p>Continue your lessons and track your progress.</p></div><div className="edu-heading-icon"><GraduationCap size={30}/></div></div>
      {notice && <div className="edu-notice" role="status">{notice}</div>}
      {loading ? <p className="edu-muted">Loading your learning centre…</p> : activeEnrollments.length === 0 ? (
        <div className="edu-empty"><div className="edu-empty-icon"><GraduationCap size={38}/></div><h2>Your learning centre is empty</h2><p>Enrol in a free course or complete checkout after a payment provider is connected. Your lessons and progress will appear here.</p><button className="edu-primary" onClick={() => onNavigate("Explore")}>Browse courses</button></div>
      ) : <div className="edu-learning-layout">
        <div className="edu-enrolled-list"><h2>Your courses</h2>{activeEnrollments.map(enrollment => {
          const course = courses.find(item => item.id === enrollment.course_id);
          if (!course) return null;
          return <button key={enrollment.id} className={"edu-enrolled-course" + (selectedCourse?.id === course.id ? " selected" : "")} onClick={() => setSelectedCourse(course)}>
            <BookOpen size={22}/><span><b>{course.title}</b><small>{course.category}</small></span><ChevronRight size={18}/>
          </button>;
        })}</div>
        <div className="edu-learning-content">
          {currentCourse ? <>
            <h2>{currentCourse.title}</h2><p>{currentCourse.description}</p>
            <div className="edu-progress"><div><span>Course progress</span><b>{lessons.length ? Math.round(completedLessonIds.filter(id => lessons.some(lesson => lesson.id === id)).length / lessons.length * 100) : 0}%</b></div><progress max={lessons.length || 1} value={completedLessonIds.filter(id => lessons.some(lesson => lesson.id === id)).length}/></div>
            {lessons.length === 0 ? <p className="edu-muted">This course does not have lessons yet.</p> : <div className="edu-lesson-list">{lessons.map(lesson => {
              const completed = completedLessonIds.includes(lesson.id);
              return <article className="edu-lesson-card" key={lesson.id}>
                <div className="edu-lesson-top"><span>Lesson {lesson.position}</span>{completed ? <span className="edu-status success"><CheckCircle2 size={14}/> Complete</span> : <span className="edu-status pending"><Clock3 size={14}/> In progress</span>}</div>
                <h3>{lesson.title}</h3>
                {lesson.content && <p className="edu-lesson-text">{lesson.content}</p>}
                {lesson.video_url && <a className="edu-secondary" href={lesson.video_url} target="_blank" rel="noreferrer">Open lesson video</a>}
                <button className="edu-primary" disabled={busy || completed} onClick={() => void completeLesson(lesson)}>{completed ? "Completed" : "Mark lesson complete"}</button>
              </article>;
            })}</div>}
            {certificates.some(item => item.course_id === currentCourse.id) && <div className="edu-info-panel"><Award/><b>Certificate earned</b><p>{certificates.find(item => item.course_id === currentCourse.id)?.certificate_code}</p></div>}
          </> : <div className="edu-empty compact"><p>Select one of your courses to view its lessons.</p></div>}
        </div>
      </div>}
      <div className="edu-section-heading"><h2>Certificates</h2><span>{certificates.length} earned</span></div>
      {certificates.length === 0 ? <p className="edu-muted">Finish every lesson in an enrolled course to earn a certificate.</p> : <div className="edu-certificate-list">{certificates.map(certificate => <article key={certificate.id}><Award size={25}/><span><b>{courses.find(course => course.id === certificate.course_id)?.title ?? "SKILLUP course"}</b><small>{certificate.certificate_code} · {formatDate(certificate.issued_at)}</small></span></article>)}</div>}
    </section>;
  }

  if (mode === "wallet") {
    const approvedTeacher = isApprovedTeacher;
    return <section className="edu-wallet-page">
      <div className="edu-wallet-summary">
        <div className="edu-wallet-icon"><Wallet size={28}/></div>
        <div><span className="eyebrow">TEACHER WALLET</span><h2>{formatMoney(spendableBalance, "USD")}</h2><p>Available balance · USD</p></div>
      </div>
      {!approvedTeacher && <div className="edu-info-panel"><LockKeyhole/><b>Teacher wallet access is reserved for approved teachers.</b><p>Your wallet will activate when your teacher application is approved and a confirmed course sale is recorded.</p></div>}
      {approvedTeacher && <form className="edu-form" onSubmit={requestWithdrawal}>
        <h3>Request a withdrawal</h3>
        <p>Requests are reviewed manually. No payout is sent automatically by this form.</p>
        <label>Amount in USD<input type="number" min="1" max={spendableBalance / 100} step="0.01" value={withdrawAmount} onChange={event => setWithdrawAmount(event.target.value)} placeholder="0.00" required/></label>
        <label>Payout method<select value={withdrawMethod} onChange={event => setWithdrawMethod(event.target.value as "mobile_money" | "bank_transfer")}><option value="mobile_money">Mobile money</option><option value="bank_transfer">Bank transfer</option></select></label>
        <label>Destination details<textarea value={withdrawDetails} onChange={event => setWithdrawDetails(event.target.value)} rows={3} maxLength={300} placeholder="Mobile-money number and account holder, or bank name and account details." required/></label>
        <button className="edu-primary" type="submit" disabled={busy || spendableBalance <= 0}>Submit withdrawal request</button>
      </form>}
      <div className="edu-section-heading"><h3>Wallet activity</h3><button className="edu-refresh" onClick={() => void refreshData()}><RefreshCw size={16}/> Refresh</button></div>
      {ledger.length === 0 ? <p className="edu-muted">Confirmed course sales and processed withdrawals will appear here. There are no simulated wallet credits.</p> : <div className="edu-ledger-list">{ledger.map(entry => <article key={entry.id}><span className={entry.amount_cents < 0 ? "debit" : "credit"}>{formatMoney(entry.amount_cents, entry.currency)}</span><div><b>{entry.description || entry.entry_type.replace(/_/g," ")}</b><small>{formatDate(entry.created_at)}</small></div></article>)}</div>}
      <div className="edu-section-heading"><h3>Withdrawal requests</h3></div>
      {withdrawals.length === 0 ? <p className="edu-muted">No withdrawal requests yet.</p> : <div className="edu-ledger-list">{withdrawals.map(row => <article key={row.id}><span className="debit">{formatMoney(row.amount_cents,row.currency)}</span><div><b>{row.status.replace(/_/g," ")}</b><small>{formatDate(row.created_at)} · {row.payout_method.replace(/_/g," ")}</small></div></article>)}</div>}
    </section>;
  }

  return <section className="edu-admin-page">
    <div className="edu-heading"><div><span className="eyebrow">SKILLUP CONTROL ROOM</span><h1>Admin dashboard</h1><p>Review teachers, course publishing, payments and payouts.</p></div><div className="edu-heading-icon"><ShieldCheck size={30}/></div></div>
    {notice && <div className="edu-notice" role="status">{notice}</div>}
    <div className="edu-admin-stats">
      <div><b>{courses.filter(row => row.status === "pending_review").length}</b><span>Courses to review</span></div>
      <div><b>{orders.filter(row => row.status === "awaiting_payment_setup" || row.status === "pending_payment").length}</b><span>Payment requests</span></div>
      <div><b>{withdrawals.filter(row => row.status === "pending").length}</b><span>Withdrawal requests</span></div>
    </div>
    <div className="edu-admin-heading"><h2>Teacher applications</h2><button className="edu-refresh" onClick={() => void refreshData()}><RefreshCw size={16}/> Refresh</button></div>
    <AdminTeacherQueue client={client} busy={busy} setNotice={setNotice} notes={teacherNotes} setNotes={setTeacherNotes} onReview={reviewTeacher}/>
    <div className="edu-admin-heading"><h2>Course publishing review</h2></div>
    {courses.filter(row => row.status === "pending_review").length === 0 ? <p className="edu-muted">No courses are waiting for review.</p> : courses.filter(row => row.status === "pending_review").map(course => <article className="edu-admin-card" key={course.id}>
      <b>{course.title}</b><p>{course.description}</p><small>{course.category} · {formatMoney(course.price_cents,course.currency)} · Teacher {course.teacher_id.slice(0,8)}</small>
      <textarea value={courseNotes[course.id] ?? ""} onChange={event => setCourseNotes(current => ({...current,[course.id]:event.target.value}))} rows={2} placeholder="Review note (required to reject)"/>
      <div className="edu-action-row"><button className="edu-primary" disabled={busy} onClick={() => void reviewCourse(course,"published")}>Approve and publish</button><button className="edu-danger" disabled={busy} onClick={() => void reviewCourse(course,"rejected")}>Reject</button></div>
    </article>)}
    <div className="edu-admin-heading"><h2>Payment verification</h2></div>
    {orders.filter(row => row.status !== "paid" && row.status !== "failed" && row.status !== "refunded").length === 0 ? <p className="edu-muted">No course purchase requests await payment setup or verification.</p> : orders.filter(row => row.status !== "paid" && row.status !== "failed" && row.status !== "refunded").map(order => <article className="edu-admin-card" key={order.id}>
      <b>Course order {order.id.slice(0,8)}</b><p>{formatMoney(order.amount_cents,order.currency)} · Learner {order.learner_id.slice(0,8)}</p>
      <span className="edu-status pending">{order.status.replace(/_/g," ")}</span>
      <label>Verified external payment reference<input value={paymentRefs[order.id] ?? ""} onChange={event => setPaymentRefs(current => ({...current,[order.id]:event.target.value}))} placeholder="Enter reference only after checking payment"/></label>
      <button className="edu-primary" disabled={busy || (paymentRefs[order.id] ?? "").trim().length < 4} onClick={() => void confirmOrderPayment(order)}>Confirm payment and unlock course</button>
      <p className="edu-footnote">This manual action must only be used after the payment is genuinely received and verified outside SKILLUP.</p>
    </article>)}
    <div className="edu-admin-heading"><h2>Teacher withdrawals</h2></div>
    {withdrawals.filter(row => row.status !== "paid" && row.status !== "rejected").length === 0 ? <p className="edu-muted">No withdrawal requests need action.</p> : withdrawals.filter(row => row.status !== "paid" && row.status !== "rejected").map(row => <article className="edu-admin-card" key={row.id}>
      <b>{formatMoney(row.amount_cents,row.currency)} · {row.payout_method.replace("_"," ")}</b><p>Teacher {row.teacher_id.slice(0,8)} · {row.payout_details}</p><span className="edu-status pending">{row.status}</span>
      {row.status === "pending" && <button className="edu-secondary" disabled={busy} onClick={() => void updateWithdrawal(row,"approved")}>Approve request</button>}
      {row.status === "approved" && <>
        <label>Verified payout transfer reference<input value={payoutRefs[row.id] ?? ""} onChange={event => setPayoutRefs(current => ({...current,[row.id]:event.target.value}))} placeholder="Enter transfer reference"/></label>
        <button className="edu-primary" disabled={busy || (payoutRefs[row.id] ?? "").trim().length < 4} onClick={() => void updateWithdrawal(row,"paid")}>Confirm payout sent</button>
      </>}
      <button className="edu-danger" disabled={busy} onClick={() => void updateWithdrawal(row,"rejected")}>Reject request</button>
    </article>)}
  </section>;
}

function AdminTeacherQueue({ client, busy, setNotice, notes, setNotes, onReview }: {
  client: SupabaseClient;
  busy: boolean;
  setNotice: (value: string) => void;
  notes: Record<string,string>;
  setNotes: (updater: (current: Record<string,string>) => Record<string,string>) => void;
  onReview: (application: TeacherApplication, status: "approved" | "rejected") => Promise<void>;
}) {
  const [applications, setApplications] = useState<TeacherApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const load = async () => {
    setLoading(true);
    const { data, error } = await client.from("teacher_applications").select("*").eq("status","pending").order("created_at",{ascending:true});
    if (error) setNotice(error.message);
    else setApplications((data ?? []) as TeacherApplication[]);
    setLoading(false);
  };
  useEffect(() => { void load(); }, [client]);
  if (loading) return <p className="edu-muted">Loading teacher applications…</p>;
  if (!applications.length) return <p className="edu-muted">No teacher applications are waiting for review.</p>;
  return <div className="edu-admin-queue">{applications.map(application => <article className="edu-admin-card" key={application.id}>
    <b>{application.expertise}</b><p>{application.experience || "No experience details supplied."}</p>
    {application.motivation && <p><b>Why they want to teach:</b> {application.motivation}</p>}
    {application.portfolio_url && <a href={application.portfolio_url} target="_blank" rel="noreferrer">Open portfolio</a>}
    <label>Review note<textarea rows={2} value={notes[application.id] ?? ""} onChange={event => setNotes(current => ({...current,[application.id]:event.target.value}))} placeholder="Reason or feedback for the applicant"/></label>
    <div className="edu-action-row">
      <button className="edu-primary" disabled={busy} onClick={() => void (async () => { await onReview(application,"approved"); await load(); })()}>Approve teacher</button>
      <button className="edu-danger" disabled={busy || !(notes[application.id] ?? "").trim()} onClick={() => void (async () => { await onReview(application,"rejected"); await load(); })()}>Reject</button>
    </div>
  </article>)}</div>;
}
