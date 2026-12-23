import {useEffect,useState} from "react";
import {BookOpen,CheckCircle2,Clock} from "lucide-react";
import {supabase} from "../lib/supabase";
type Props={course:any;userId:string};
export default function CourseEnrollment({course,userId}:Props){
 const [status,setStatus]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{let alive=true;if(!supabase||!userId||!course?.id)return;supabase.from("course_enrollments").select("status").eq("course_id",course.id).eq("student_id",userId).maybeSingle().then(({data})=>{if(alive)setStatus(data?.status||null)});return()=>{alive=false}},[course?.id,userId]);
 const request=async()=>{if(!supabase||!userId)return;setBusy(true);setError("");const {data,error:e}=await supabase.from("course_enrollments").insert({course_id:course.id,student_id:userId,teacher_id:course.teacher_id,amount_cents:course.price_cents||0,currency:course.currency||"USD",status:"awaiting_payment"}).select("status").single();if(e){if(e.code==="23505"){const existing=await supabase.from("course_enrollments").select("status").eq("course_id",course.id).eq("student_id",userId).maybeSingle();setStatus(existing.data?.status||"awaiting_payment")}else setError(e.message)}else setStatus(data.status);setBusy(false)};
 if(course.teacher_id===userId)return <p className="create-hint">This is your course.</p>;
 return <div className="course-enrollment">
 {status==="active"?<p className="upload-success"><CheckCircle2/> You are enrolled in this course.</p>:status==="awaiting_payment"||status==="pending_review"?<p className="create-hint"><Clock/> Enrollment request recorded. Payment and access are not yet confirmed.</p>:status==="rejected"?<p className="upload-error">Your previous enrollment request was declined. Please contact support.</p>:<button className="create-submit" disabled={busy} onClick={()=>void request()}><BookOpen/> {busy?"Sending request…":"Request to enroll"}</button>}
 {error&&<p className="upload-error">{error}</p>}
 <small className="create-hint">No payment is taken here. Course access is granted only after payment is verified.</small>
 </div>
}