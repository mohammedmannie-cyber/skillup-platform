import {useCallback,useEffect,useState} from "react";
import {Award,CheckCircle2,Copy,Download,Loader2,RefreshCw} from "lucide-react";
import {supabase} from "../lib/supabase";

type Certificate={id:string;student_name:string;course_title:string;teacher_name:string;verification_code:string;lessons_completed:number;lessons_total:number;issued_at:string};
type Props={userId:string};
const esc=(value:string)=>value.replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]||ch));
function printCertificate(c:Certificate){
 const w=window.open("about:blank","_blank");
 if(!w){alert("Allow pop-ups to open your certificate, then try again.");return;}
 w.opener=null;
 const verify=window.location.origin+"/?verify="+encodeURIComponent(c.verification_code);
 w.document.write(`<!doctype html><html><head><title>SKILLUP Certificate</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>
 @page{size:landscape;margin:12mm}*{box-sizing:border-box}body{margin:0;background:#f4f1e9;font-family:Georgia,serif;color:#17243a}.sheet{min-height:180mm;border:10px double #c49a42;padding:18mm 15mm;text-align:center;background:#fffdf8;position:relative}.brand{font:700 18px Arial;letter-spacing:5px;color:#17243a}.brand span{color:#c49a42}.eyebrow{font:12px Arial;letter-spacing:4px;color:#9a7734;margin-top:16px}.title{font-size:42px;margin:12px 0;color:#17243a}.name{font-size:34px;color:#a17b2e;margin:14px 0 8px;border-bottom:1px solid #d8c79e;display:inline-block;padding:0 35px 8px}.course{font-size:25px;font-weight:bold;margin:12px}.meta{font:13px Arial;color:#596579;margin-top:26px}.code{font:12px Arial;margin-top:12px;color:#596579}.verify{font:11px Arial;margin-top:8px;color:#596579;overflow-wrap:anywhere}@media print{body{background:white}.sheet{min-height:175mm}}</style></head><body><main class="sheet"><div class="brand">SKILL<span>UP</span></div><div class="eyebrow">CERTIFICATE OF COMPLETION</div><h1 class="title">This certificate is proudly presented to</h1><div class="name">${esc(c.student_name)}</div><p>for successfully completing the course</p><div class="course">${esc(c.course_title)}</div><p>Instructor: ${esc(c.teacher_name)}</p><div class="meta">Issued ${new Date(c.issued_at).toLocaleDateString()} · ${c.lessons_completed} of ${c.lessons_total} lessons completed</div><div class="code">Certificate ID: ${esc(c.verification_code)}</div><div class="verify">Verify: ${esc(verify)}</div></main><script>window.onload=()=>window.print()<\/script></body></html>`);
 w.document.close();
}
export default function StudentCertificates({userId}:Props){
 const [rows,setRows]=useState<Certificate[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const load=useCallback(async()=>{if(!supabase||!userId)return;setLoading(true);setError("");const {data,error}=await supabase.from("course_certificates").select("id,student_name,course_title,teacher_name,verification_code,lessons_completed,lessons_total,issued_at").eq("student_id",userId).order("issued_at",{ascending:false});if(error)setError(error.message);else setRows((data||[]) as Certificate[]);setLoading(false);},[userId]);
 useEffect(()=>{void load();},[load]);
 return <section className="page-section" style={{padding:"18px 0"}}><div className="teacher-dashboard-heading"><div><span className="eyebrow">YOUR ACHIEVEMENTS</span><h2>My certificates</h2><p>Certificates are issued after every lesson in a course is completed.</p></div><button className="small-button" onClick={()=>void load()}><RefreshCw size={15}/> Refresh</button></div>{error&&<p className="upload-error">{error}</p>}{loading?<p className="create-hint"><Loader2 size={16}/> Loading certificates…</p>:!rows.length?<div className="teacher-dashboard-empty"><Award size={30}/><h3>Your certificates will appear here</h3><p>Complete all lessons in an enrolled course to earn your first certificate.</p></div>:<div className="teacher-course-list">{rows.map(c=><article className="student-course-card" key={c.id}><div><b><Award size={17}/> {c.course_title}</b><span>{c.student_name} · Issued {new Date(c.issued_at).toLocaleDateString()}</span><small className="upload-success"><CheckCircle2 size={14}/> Verified certificate · {c.lessons_completed}/{c.lessons_total} lessons</small><small>Certificate ID: {c.verification_code}</small></div><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button className="small-button" onClick={()=>printCertificate(c)}><Download size={15}/> Save as PDF / Print</button><button className="small-button" onClick={()=>{void navigator.clipboard.writeText(window.location.origin+"/?verify="+encodeURIComponent(c.verification_code));}}><Copy size={15}/> Copy verify link</button></div></article>)}</div>}</section>;
}
