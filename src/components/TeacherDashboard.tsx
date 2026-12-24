import {useCallback,useEffect,useState} from "react";
import {ArrowLeft,BookOpen,Users,Clock,RefreshCw,GraduationCap,Video,PlusCircle,CalendarDays,MessageCircle} from "lucide-react";
import {supabase} from "../lib/supabase";
import LiveClassroom from "./LiveClassroom";
import CourseLessons from "./CourseLessons";
type Props={userId:string;onBack:()=>void;onOpenCourses:()=>void;onOpenMessages:()=>void;onOpenWorkshops:()=>void};
type RequestRow={id:string;course_id:string;student_id:string;status:string;amount_cents:number;currency:string;created_at:string;access_option:any};
type Section="Overview"|"Courses"|"Students"|"Live classes"|"Workshops";
export default function TeacherDashboard({userId,onBack,onOpenCourses,onOpenMessages,onOpenWorkshops}:Props){
 const [section,setSection]=useState<Section>("Overview");
 const [studentFilter,setStudentFilter]=useState<"all"|"awaiting_payment"|"active"|"other">("all");
 const [lessonCourse,setLessonCourse]=useState<any|null>(null),[submittingCourse,setSubmittingCourse]=useState<string|null>(null);
 const [approved,setApproved]=useState<boolean|null>(null),[courses,setCourses]=useState<any[]>([]),[requests,setRequests]=useState<RequestRow[]>([]),[names,setNames]=useState<Record<string,string>>({}),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const load=useCallback(async()=>{
  if(!supabase||!userId)return;setLoading(true);setError("");
  const app=await supabase.from("teacher_applications").select("status").eq("user_id",userId).eq("status","approved").limit(1).maybeSingle();
  if(app.error){setError(app.error.message);setLoading(false);return;}
  const isApproved=!!app.data;setApproved(isApproved);
  if(!isApproved){setCourses([]);setRequests([]);setLoading(false);return;}
  const cr=await supabase.from("courses").select("id,title,status,category,created_at").eq("teacher_id",userId).order("created_at",{ascending:false});
  if(cr.error){setError(cr.error.message);setLoading(false);return;}
  const list=cr.data||[];setCourses(list);
  const er=await supabase.from("course_enrollments").select("id,course_id,student_id,status,amount_cents,currency,created_at,access_option").eq("teacher_id",userId).order("created_at",{ascending:false});
  if(er.error){setError(er.error.message);setLoading(false);return;}
  const rows=(er.data||[]) as RequestRow[];setRequests(rows);
  const ids=[...new Set(rows.map(x=>x.student_id))];
  if(ids.length){const pr=await supabase.from("profiles").select("id,full_name").in("id",ids);if(pr.error){setNames({});}else setNames(Object.fromEntries((pr.data||[]).map((p:any)=>[p.id,p.full_name||"SKILLUP student"])));}
  setLoading(false);
 },[userId]);
 useEffect(()=>{void load()},[load]);
 const courseName=(id:string)=>courses.find(c=>c.id===id)?.title||"Course";
 const submitForReview=async(course:any)=>{if(!supabase)return;setSubmittingCourse(course.id);setError("");const {count,error:countError}=await supabase.from("course_lessons").select("id",{count:"exact",head:true}).eq("course_id",course.id).eq("teacher_id",userId);if(countError){setError(countError.message);setSubmittingCourse(null);return;}if(!count||count<1){setError("Add at least one lesson before submitting this course for admin review. Open Manage lessons first.");setSubmittingCourse(null);return;}const {error:e}=await supabase.from("courses").update({status:"pending_review",review_note:null}).eq("id",course.id).eq("teacher_id",userId).in("status",["draft","rejected"]);if(e)setError(e.message);else{setCourses(old=>old.map(c=>c.id===course.id?{...c,status:"pending_review"}:c));}setSubmittingCourse(null);};
 const tabs:Section[]=["Overview","Courses","Students","Live classes","Workshops"];
 return <section className="page-section teacher-dashboard">
  <button className="back-button" onClick={onBack}><ArrowLeft size={18}/> Back</button>
  <span className="eyebrow">TEACHER WORKSPACE</span><h1 className="page-title">Teacher <em>Dashboard.</em></h1>
  {loading?<p className="empty-state">Loading your teaching workspace…</p>:!approved?<div className="teacher-dashboard-empty"><GraduationCap size={30}/><h2>Teacher access required</h2><p>This dashboard opens after your teacher application is approved. Public skill videos remain available to all members.</p></div>:<>
   <div className="teacher-dashboard-tabs" role="tablist">{tabs.map(t=><button key={t} className={section===t?"active":""} onClick={()=>setSection(t)}>{t}</button>)}</div>
   {error&&<p className="upload-error" role="alert">{error}</p>}
   {section==="Overview"&&<>
    <div className="teacher-dashboard-stats"><article><BookOpen/><b>{courses.length}</b><span>My courses</span></article><article><Users/><b>{requests.length}</b><span>Student requests</span></article><article><Clock/><b>{requests.filter(r=>r.status==="awaiting_payment").length}</b><span>Awaiting payment</span></article></div>
    <div className="teacher-dashboard-heading"><div><h2>Teaching tools</h2><p>Manage your learning activities from one place.</p></div><button className="small-button" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>
    <div className="teacher-tool-grid">
     <button onClick={()=>setSection("Courses")}><BookOpen/><b>Manage courses</b><span>Create and review your courses</span></button>
     <button onClick={()=>setSection("Students")}><Users/><b>Students</b><span>See course enrollment requests</span></button>
     <button onClick={()=>setSection("Live classes")}><Video/><b>Live classes</b><span>Publish and host Agora lessons</span></button>
     <button onClick={onOpenWorkshops}><CalendarDays/><b>Workshops</b><span>Manage workshops and registrations</span></button>
     <button onClick={onOpenMessages}><MessageCircle/><b>Messages</b><span>Talk with learners</span></button>
    </div>
    <div className="teacher-dashboard-heading"><div><h2>Recent student requests</h2><p>Latest requests for your courses.</p></div><button className="small-button" onClick={()=>setSection("Students")}>View all</button></div>
    {!requests.length?<p className="empty-state">No student requests yet.</p>:<div className="teacher-request-list">{requests.slice(0,5).map(r=><article className="teacher-request-card" key={r.id}><div><b>{names[r.student_id]||"SKILLUP student"}</b><span>{courseName(r.course_id)}</span><small>{r.access_option?.label||"Access option not specified"} · {new Date(r.created_at).toLocaleDateString()}</small></div><div className="teacher-request-meta"><strong>{((r.amount_cents||0)/100).toLocaleString(undefined,{style:"currency",currency:r.currency||"USD"})}</strong><span className={"teacher-request-status "+(r.status==="awaiting_payment"?"pending":"")}>{r.status.replace(/_/g," ")}</span></div></article>)}</div>}
   </>}
   {section==="Courses"&&<>{lessonCourse?<><button className="back-button" onClick={()=>setLessonCourse(null)}>← Back to my courses</button><div className="teacher-dashboard-heading"><div><h2>{lessonCourse.title}</h2><p>Build and manage the lessons in this course.</p></div></div><CourseLessons courseId={lessonCourse.id} userId={userId} mode="teacher"/></>:<><div className="teacher-dashboard-heading"><div><h2>My courses</h2><p>Create courses and manage their lessons.</p></div><button className="small-button" onClick={onOpenCourses}><PlusCircle size={15}/> Create course</button></div>{!courses.length?<p className="empty-state">You have not created any courses yet. Start by creating your first course.</p>:<div className="teacher-course-list">{courses.map(c=><article key={c.id}><div><b>{c.title}</b><span>{c.category||"General"} · {c.status.replace(/_/g," ")}</span></div><div className="teacher-course-actions"><button className="small-button" onClick={()=>setLessonCourse(c)}>Manage lessons</button>{(c.status==="draft"||c.status==="rejected")&&<button className="small-button" disabled={submittingCourse===c.id} onClick={()=>void submitForReview(c)}>{submittingCourse===c.id?"Submitting…":"Submit for review"}</button>}</div></article>)}</div>}<button className="learn-primary teacher-action-button" onClick={onOpenCourses}>Open course creator</button></>}</>}
   {section==="Students"&&<><div className="teacher-dashboard-heading"><div><h2>Manage students</h2><p>Review enrollment progress and follow your learners.</p></div><button className="small-button" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div><div className="teacher-student-summary"><article><b>{requests.length}</b><span>All requests</span></article><article><b>{requests.filter(r=>r.status==="awaiting_payment"||r.status==="pending_review").length}</b><span>Pending</span></article><article><b>{requests.filter(r=>r.status==="active").length}</b><span>Active students</span></article><article><b>{requests.filter(r=>r.status==="rejected").length}</b><span>Declined</span></article></div><div className="teacher-student-filters" aria-label="Filter students">{([{id:"all",label:"All"},{id:"awaiting_payment",label:"Pending"},{id:"active",label:"Active students"},{id:"other",label:"Other"}] as const).map(f=><button key={f.id} className={studentFilter===f.id?"active":""} onClick={()=>setStudentFilter(f.id)}>{f.label}</button>)}</div>{!requests.length?<p className="empty-state">No student requests yet. New requests will appear here.</p>:<div className="teacher-request-list">{requests.filter(r=>studentFilter==="all"||(studentFilter==="awaiting_payment"&&(r.status==="awaiting_payment"||r.status==="pending_review"))||(studentFilter==="active"&&r.status==="active")||(studentFilter==="other"&&r.status!=="active"&&r.status!=="awaiting_payment"&&r.status!=="pending_review")).map(r=><article className="teacher-request-card" key={r.id}><div><b>{names[r.student_id]||"SKILLUP student"}</b><span>{courseName(r.course_id)}</span><small>{r.access_option?.label||"Access option not specified"} · Requested {new Date(r.created_at).toLocaleDateString()}</small></div><div className="teacher-request-meta"><strong>{((r.amount_cents||0)/100).toLocaleString(undefined,{style:"currency",currency:r.currency||"USD"})}</strong><span className={"teacher-request-status "+(r.status==="awaiting_payment"||r.status==="pending_review"?"pending":"")}>{r.status.replace(/_/g," ")}</span></div></article>)}</div>}{requests.filter(r=>studentFilter==="all"||(studentFilter==="awaiting_payment"&&(r.status==="awaiting_payment"||r.status==="pending_review"))||(studentFilter==="active"&&r.status==="active")||(studentFilter==="other"&&r.status!=="active"&&r.status!=="awaiting_payment"&&r.status!=="pending_review")).length===0&&<p className="empty-state">No students in this filter.</p>}<p className="create-hint">You can monitor requests and active learners here. Payment approval remains an admin responsibility; teachers cannot activate paid access themselves.</p></>}
   {section==="Live classes"&&<><div className="teacher-dashboard-heading"><div><h2>Live teaching</h2><p>Use the existing secure Agora classroom and lesson booking system.</p></div></div><LiveClassroom userId={userId}/></>}
   {section==="Workshops"&&<div className="teacher-dashboard-empty"><CalendarDays size={28}/><h2>Workshops</h2><p>Open the Workshops area to create and manage your workshops and view learner registrations.</p><button className="learn-primary teacher-action-button" onClick={onOpenWorkshops}>Open workshops</button></div>}
  </>}
 </section>;
}
