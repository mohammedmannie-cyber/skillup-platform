import {useCallback,useEffect,useState} from "react";
import {ArrowLeft,BookOpen,Users,Clock,RefreshCw,GraduationCap} from "lucide-react";
import {supabase} from "../lib/supabase";
type Props={userId:string;onBack:()=>void};
type RequestRow={id:string;course_id:string;student_id:string;status:string;amount_cents:number;currency:string;created_at:string;access_option:any};
export default function TeacherDashboard({userId,onBack}:Props){
 const [approved,setApproved]=useState<boolean|null>(null),[courses,setCourses]=useState<any[]>([]),[requests,setRequests]=useState<RequestRow[]>([]),[names,setNames]=useState<Record<string,string>>({}),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const load=useCallback(async()=>{
  if(!supabase||!userId)return;setLoading(true);setError("");
  const app=await supabase.from("teacher_applications").select("status").eq("user_id",userId).eq("status","approved").limit(1).maybeSingle();
  if(app.error){setError(app.error.message);setLoading(false);return;}
  const isApproved=!!app.data;setApproved(isApproved);
  if(!isApproved){setCourses([]);setRequests([]);setLoading(false);return;}
  const cr=await supabase.from("courses").select("id,title,status,category").eq("teacher_id",userId).order("created_at",{ascending:false});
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
 return <section className="page-section teacher-dashboard">
  <button className="back-button" onClick={onBack}><ArrowLeft size={18}/> Back</button>
  <span className="eyebrow">TEACHER WORKSPACE</span><h1 className="page-title">Teacher <em>Dashboard.</em></h1>
  {loading?<p className="empty-state">Loading your teaching workspace…</p>:!approved?<div className="teacher-dashboard-empty"><GraduationCap size={30}/><h2>Teacher access required</h2><p>This dashboard is available after your teacher application is approved.</p></div>:<>
   <div className="teacher-dashboard-stats"><article><BookOpen/><b>{courses.length}</b><span>My courses</span></article><article><Users/><b>{requests.length}</b><span>Enrollment requests</span></article><article><Clock/><b>{requests.filter(r=>r.status==="awaiting_payment").length}</b><span>Awaiting payment</span></article></div>
   <div className="teacher-dashboard-heading"><div><h2>Enrollment requests</h2><p>Students who have requested to join your courses.</p></div><button className="small-button" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>
   {error&&<p className="upload-error">{error}</p>}
   {!requests.length?<p className="empty-state">No student requests yet. New requests will appear here.</p>:<div className="teacher-request-list">{requests.map(r=><article className="teacher-request-card" key={r.id}><div><b>{names[r.student_id]||"SKILLUP student"}</b><span>{courseName(r.course_id)}</span><small>{r.access_option?.label||"Access option not specified"} · {new Date(r.created_at).toLocaleDateString()}</small></div><div className="teacher-request-meta"><strong>{((r.amount_cents||0)/100).toLocaleString(undefined,{style:"currency",currency:r.currency||"USD"})}</strong><span className={"teacher-request-status "+(r.status==="awaiting_payment"?"pending":"")}>{r.status.replaceAll("_"," ")}</span></div></article>)}</div>}
   <div className="teacher-dashboard-heading"><div><h2>My courses</h2><p>Courses you created and their current status.</p></div></div>
   {!courses.length?<p className="empty-state">You have not created any courses yet.</p>:<div className="teacher-course-list">{courses.map(c=><article key={c.id}><b>{c.title}</b><span>{c.category} · {c.status}</span></article>)}</div>}
   <p className="create-hint">Payment verification and granting course access are not available yet. This dashboard currently lets you view requests only.</p>
  </>}
 </section>;
}