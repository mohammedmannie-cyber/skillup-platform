import {useCallback,useEffect,useState} from "react";
import {BookOpen,CheckCircle2,Clock,GraduationCap,Loader2,RefreshCw} from "lucide-react";
import {supabase} from "../lib/supabase";

type Props={userId:string;onOpenCourse:(course:any)=>void;onOpenTeaching:()=>void;onExploreCourses:()=>void};
type Enrollment={id:string;course_id:string;status:string;access_option:any;access_expires_at:string|null;created_at:string;amount_cents:number;currency:string;course:any;completed:number;total:number};

export default function StudentDashboard({userId,onOpenCourse,onOpenTeaching,onExploreCourses}:Props){
 const [rows,setRows]=useState<Enrollment[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const load=useCallback(async()=>{
  if(!supabase||!userId)return;
  setLoading(true);setError("");
  try{
   const result=await supabase.from("course_enrollments").select("id,course_id,status,access_option,access_expires_at,created_at,amount_cents,currency").eq("student_id",userId).order("created_at",{ascending:false});
   if(result.error)throw result.error;
   const enrollments=result.data||[];
   const courseIds=[...new Set(enrollments.map((r:any)=>r.course_id))];
   if(!courseIds.length){setRows([]);return;}
   const courseResult=await supabase.from("courses").select("id,teacher_id,title,description,category,level,language,price_cents,currency,pricing_options,status,cover_image_url,duration_minutes,published_at").in("id",courseIds);
   if(courseResult.error)throw courseResult.error;
   const courses=courseResult.data||[];
   const lessonResult=await supabase.from("course_lessons").select("id,course_id").in("course_id",courseIds);
   if(lessonResult.error)throw lessonResult.error;
   const lessonIds=(lessonResult.data||[]).map((l:any)=>l.id);
   const progressResult=lessonIds.length?await supabase.from("lesson_progress").select("lesson_id").eq("learner_id",userId).in("lesson_id",lessonIds):{data:[],error:null};
   if(progressResult.error)throw progressResult.error;
   const progressIds=new Set((progressResult.data||[]).map((p:any)=>p.lesson_id));
   setRows(enrollments.map((e:any)=>{const course=courses.find((c:any)=>c.id===e.course_id)||null;const lessons=(lessonResult.data||[]).filter((l:any)=>l.course_id===e.course_id);return {...e,course,total:lessons.length,completed:lessons.filter((l:any)=>progressIds.has(l.id)).length};}).filter((e:any)=>e.course));
  }catch(e){setError(e instanceof Error?e.message:"Could not load your courses.");}
  finally{setLoading(false);}
 },[userId]);
 useEffect(()=>{void load();},[load]);
 const isActive=(r:Enrollment)=>r.status==="active"&&(!r.access_expires_at||new Date(r.access_expires_at).getTime()>Date.now());
 const activeRows=rows.filter(isActive);
 return <section className="page-section student-dashboard">
  <div className="teacher-dashboard-heading"><div><span className="eyebrow">YOUR LEARNING SPACE</span><h1 className="page-title">Student <em>Dashboard</em></h1><p>Continue your courses and follow your learning progress.</p></div><button className="small-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></div>
  <div className="teacher-student-summary"><article><b>{activeRows.length}</b><span>Active courses</span></article><article><b>{rows.filter(r=>r.status==="awaiting_payment"||r.status==="pending_review").length}</b><span>Pending</span></article><article><b>{activeRows.reduce((n,r)=>n+r.completed,0)}</b><span>Lessons completed</span></article></div>
  {error&&<p className="upload-error" role="alert">{error}</p>}
  {loading?<p className="create-hint"><Loader2 size={16}/> Loading your learning dashboard…</p>:!rows.length?<div className="teacher-dashboard-empty"><BookOpen size={30}/><h2>Your learning journey starts here</h2><p>Explore courses, enroll, and your courses will appear here.</p><button className="learn-primary" onClick={onExploreCourses}>Explore courses</button></div>:<div className="teacher-course-list">{rows.map(r=>{const active=isActive(r);const pending=r.status==="awaiting_payment"||r.status==="pending_review";return <article key={r.id} className="student-course-card"><div>{r.course.cover_image_url&&<img src={r.course.cover_image_url} alt="" className="student-course-cover"/>}<b>{r.course.title}</b><span>{r.course.category||"Course"} · {r.completed}/{r.total} lessons completed</span>{active?<small className="upload-success"><CheckCircle2 size={14}/> Active access</small>:<small className="create-hint"><Clock size={14}/> {pending?"Awaiting payment / activation":r.status.replace(/_/g," ")}</small>}{r.access_expires_at&&<small>Access until {new Date(r.access_expires_at).toLocaleDateString()}</small>}</div><button className="small-button" disabled={!active} onClick={()=>onOpenCourse(r.course)}>{active?"Continue learning":"View status"}</button></article>;})}</div>}
  <div className="teacher-dashboard-empty"><GraduationCap size={24}/><h2>Teaching?</h2><p>Approved teachers can manage their courses and learners in the teaching dashboard.</p><button className="small-button" onClick={onOpenTeaching}>Open Teacher Dashboard</button></div>
 </section>;
}
