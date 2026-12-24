import {useEffect,useState} from "react";
import {BookOpen,CheckCircle2,Clock} from "lucide-react";
import {supabase} from "../lib/supabase";
type Props={course:any;userId:string};
export default function CourseEnrollment({course,userId}:Props){
 const [status,setStatus]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");const options=Array.isArray(course?.pricing_options)&&course.pricing_options.length?course.pricing_options:[{type:"legacy",label:Number(course?.price_cents||0)===0?"Free":"One-time payment",duration_days:null,price_cents:course?.price_cents||0,currency:course?.currency||"USD"}];const [selected,setSelected]=useState(options[0]);
 useEffect(()=>{let alive=true;if(!supabase||!userId||!course?.id)return;supabase.from("course_enrollments").select("status").eq("course_id",course.id).eq("student_id",userId).maybeSingle().then(({data})=>{if(alive)setStatus(data?.status||null)});return()=>{alive=false}},[course?.id,userId]);
 const request=async()=>{if(!supabase||!userId)return;setBusy(true);setError("");try{const {data,error:e}=await supabase.rpc("request_course_enrollment",{p_course_id:course.id,p_option_type:selected.type});if(e)throw e;setStatus(data?.status||null);}catch(e){setError(e instanceof Error?e.message:"Could not process enrollment. Please try again.");}finally{setBusy(false);}};
 if(course.teacher_id===userId)return <p className="create-hint">This is your course.</p>;
 return <div className="course-enrollment">
 {status==="active"?<p className="upload-success"><CheckCircle2/> You are enrolled in this course.</p>:status==="awaiting_payment"||status==="pending_review"?<p className="create-hint"><Clock/> Enrollment request recorded. Payment and access are not yet confirmed.</p>:status==="rejected"?<p className="upload-error">Your previous enrollment request was declined. Please contact support.</p>:<><label className="course-access-select">Choose access option<select value={selected.type} onChange={e=>setSelected(options.find((o:any)=>o.type===e.target.value)||options[0])}>{options.map((o:any)=><option key={o.type} value={o.type}>{o.label} — {Number(o.price_cents||0)===0?"Free":`${(Number(o.price_cents)/100).toFixed(2)} ${o.currency||course.currency||"USD"}`}</option>)}</select></label><button className="create-submit" disabled={busy} onClick={()=>void request()}><BookOpen/> {busy?"Sending request…":selected.price_cents===0?"Enroll for free":"Continue with selected option"}</button></>}
 {error&&<p className="upload-error">{error}</p>}
 <small className="create-hint">{Number(selected.price_cents||0)===0?"Free courses unlock immediately after enrollment.":"No payment is taken here. Paid course access is granted after payment is verified."}</small>
 </div>
}