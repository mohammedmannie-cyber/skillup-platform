import {useCallback,useEffect,useState} from "react";
import {BookOpen,CheckCircle2,Clock,Loader2,Save,Trash2,Sparkles} from "lucide-react";
import {supabase} from "../lib/supabase";

type Lesson={id:string;course_id:string;teacher_id:string;title:string;content:string;video_path:string|null;video_url?:string|null;is_preview:boolean;position:number;duration_minutes:number};
type Props={courseId:string;userId:string;mode:"teacher"|"student"};

export default function CourseLessons({courseId,userId,mode}:Props){
 const [lessons,setLessons]=useState<Lesson[]>([]);
 const [progress,setProgress]=useState<string[]>([]);
 const [active,setActive]=useState(false);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [editing,setEditing]=useState<Lesson|null>(null);
 const [title,setTitle]=useState("");
 const [content,setContent]=useState("");
 const [duration,setDuration]=useState("0");
 const [preview,setPreview]=useState(false);
 const [file,setFile]=useState<File|null>(null);
 const [signedUrls,setSignedUrls]=useState<Record<string,string>>({});
 const [studentProgress,setStudentProgress]=useState<Array<{id:string;name:string;done:number}>>([]);
 const [selected,setSelected]=useState<string|null>(null);
 const [reportBusy,setReportBusy]=useState<string|null>(null);
 const [reports,setReports]=useState<Record<string,{headline:string;summary:string;strengths:string[];nextSteps:string[];dataNote:string}>>({});
 const [reportError,setReportError]=useState("");

 const load=useCallback(async()=>{
  if(!supabase||!courseId||!userId)return;
  setLoading(true);setError("");
  let hasAccess=mode==="teacher";
  if(mode==="student"){
   const enrollment=await supabase.from("course_enrollments").select("status,access_expires_at").eq("course_id",courseId).eq("student_id",userId).maybeSingle();
   if(enrollment.error){setError(enrollment.error.message);setLoading(false);return;}
   const row=enrollment.data;
   hasAccess=row?.status==="active"&&(!row.access_expires_at||new Date(row.access_expires_at).getTime()>Date.now());
  }
  setActive(hasAccess);
  const result=await supabase.from("course_lessons").select("id,course_id,teacher_id,title,content,video_path,video_url,is_preview,position,duration_minutes").eq("course_id",courseId).order("position");
  if(result.error){setError(result.error.message);setLoading(false);return;}
  const rows=(result.data||[]) as Lesson[];
  setLessons(rows);
  if(mode==="teacher"){
   const enrolled=await supabase.from("course_enrollments").select("student_id").eq("course_id",courseId).eq("status","active");
   const learnerIds=[...new Set((enrolled.data||[]).map((x:any)=>x.student_id))];
   if(learnerIds.length&&rows.length){
    const [progressRows,profiles]=await Promise.all([
     supabase.from("lesson_progress").select("learner_id,lesson_id").in("lesson_id",rows.map(l=>l.id)).in("learner_id",learnerIds),
     supabase.from("profiles").select("id,full_name").in("id",learnerIds)
    ]);
    const names=Object.fromEntries((profiles.data||[]).map((p:any)=>[p.id,p.full_name||"SKILLUP student"]));
    setStudentProgress(learnerIds.map(id=>({id,name:names[id]||"SKILLUP student",done:(progressRows.data||[]).filter((p:any)=>p.learner_id===id).length})));
   }else setStudentProgress([]);
  }
  if(mode==="student"){
   const visible=rows.filter(l=>l.is_preview||hasAccess);
   if(visible.length){
    const ids=visible.map(l=>l.id);
    const p=await supabase.from("lesson_progress").select("lesson_id").eq("learner_id",userId).in("lesson_id",ids);
    setProgress((p.data||[]).map((x:any)=>x.lesson_id));
   }
   const paths=rows.filter(l=>(l.is_preview||hasAccess)&&l.video_path).map(l=>l.video_path as string);
   if(paths.length){
    const signed=await supabase.storage.from("course-lessons").createSignedUrls(paths,3600);
    if(!signed.error){const map:Record<string,string>={};(signed.data||[]).forEach((x:any)=>{if(x.path&&x.signedUrl)map[x.path]=x.signedUrl});setSignedUrls(map);}
   }
  }
  setLoading(false);
 },[courseId,userId,mode]);

 useEffect(()=>{void load();},[load]);

 const reset=()=>{setEditing(null);setTitle("");setContent("");setDuration("0");setPreview(false);setFile(null);};
 const startEdit=(lesson:Lesson)=>{setEditing(lesson);setTitle(lesson.title);setContent(lesson.content||"");setDuration(String(lesson.duration_minutes||0));setPreview(lesson.is_preview);setFile(null);};
 const save=async()=>{
  if(!supabase)return;
  if(title.trim().length<2){setError("Please enter a lesson title.");return;}
  if(file&&(!["video/mp4","video/webm","video/quicktime","application/pdf","image/jpeg","image/png","image/webp","image/gif"].includes(file.type)||file.size>100*1024*1024)){setError("Choose an MP4, WebM, MOV, PDF, JPG, PNG, WebP or GIF file under 100 MB.");return;}
  setBusy(true);setError("");setNotice("");
  let videoPath=editing?.video_path||null;
  try{
   if(file){
    const ext=file.name.split(".").pop()?.toLowerCase()||"mp4";
    const path=userId+"/"+courseId+"/"+crypto.randomUUID()+"."+ext;
    const uploaded=await supabase.storage.from("course-lessons").upload(path,file,{contentType:file.type,upsert:false});
    if(uploaded.error)throw uploaded.error;
    videoPath=path;
   }
   const payload={course_id:courseId,teacher_id:userId,title:title.trim(),content:content.trim(),video_path:videoPath,is_preview:preview,position:editing?.position||lessons.length+1,duration_minutes:Math.max(0,Math.min(600,Number(duration)||0)),updated_at:new Date().toISOString()};
   const result=editing
    ?await supabase.from("course_lessons").update(payload).eq("id",editing.id).select().single()
    :await supabase.from("course_lessons").insert(payload).select().single();
   if(result.error)throw result.error;
   if(file&&editing?.video_path&&editing.video_path!==videoPath)await supabase.storage.from("course-lessons").remove([editing.video_path]);
   setNotice(editing?"Lesson updated.":"Lesson added.");reset();await load();
  }catch(e){setError(e instanceof Error?e.message:"The lesson could not be saved.");}
  finally{setBusy(false);}
 };
 const remove=async(lesson:Lesson)=>{
  if(!supabase||!window.confirm("Delete this lesson? This cannot be undone."))return;
  setBusy(true);setError("");
  const result=await supabase.from("course_lessons").delete().eq("id",lesson.id);
  if(result.error)setError(result.error.message);
  else{if(lesson.video_path)await supabase.storage.from("course-lessons").remove([lesson.video_path]);setNotice("Lesson deleted.");await load();}
  setBusy(false);
 };
 const generateStudentReport=async(studentId:string)=>{
  if(!supabase)return;setReportBusy(studentId);setReportError("");
  const result=await supabase.functions.invoke("student-progress-report",{body:{courseId,studentId}});
  if(result.error||result.data?.error){setReportError(result.data?.error||result.error?.message||"Could not create the report.");}
  else if(result.data?.report){setReports(old=>({...old,[studentId]:result.data.report}));}
  setReportBusy(null);
 };
 const markComplete=async(lesson:Lesson)=>{
  if(!supabase||!active)return;
  const result=await supabase.from("lesson_progress").upsert({learner_id:userId,lesson_id:lesson.id},{onConflict:"learner_id,lesson_id"});
  if(result.error)setError(result.error.message);else{const next=[...new Set([...progress,lesson.id])];setProgress(next);if(lessons.length>0&&next.length>=lessons.length){const issued=await supabase.rpc("issue_course_certificate",{p_course_id:courseId});if(issued.error)setNotice("All lessons completed. Certificate issuance will be available after a refresh: "+issued.error.message);else setNotice("Congratulations! Your course certificate has been issued. Find it in your Student Dashboard.");}}
 };
 if(loading)return <p className="create-hint"><Loader2 size={16}/> Loading course lessons…</p>;
 const visible=mode==="student"?lessons.filter(l=>l.is_preview||active):lessons;
 return <section className="course-lessons-panel">
  {mode==="teacher"?<div className="course-lessons-heading"><div><h3><BookOpen size={19}/> Course lessons</h3><p>Add text, video or PDF lessons. Preview lessons are visible before enrollment.</p></div><span>{lessons.length} lessons</span></div>:<div className="course-lessons-heading"><div><h3><BookOpen size={19}/> Course curriculum</h3><p>{active?"Your enrolled lessons and learning progress.":"Preview available lessons. Enroll to unlock the full course."}</p></div><span>{progress.length}/{lessons.length} complete</span></div>}
  {error&&<p className="upload-error" role="alert">{error}</p>}{notice&&<p className="upload-success" role="status">{notice}</p>}
  {mode==="teacher"&&<div className="course-lesson-editor">
   <h4>{editing?"Edit lesson":"Add a lesson"}</h4>
   <label>Lesson title<input value={title} maxLength={140} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Introduction to the topic"/></label>
   <label>Lesson notes / description<textarea value={content} maxLength={20000} onChange={e=>setContent(e.target.value)} rows={4} placeholder="Write the lesson content or instructions…"/></label>
   <label>Lesson attachment — video, image or PDF (optional)<input type="file" accept="video/mp4,video/webm,video/quicktime,application/pdf,image/jpeg,image/png,image/webp,image/gif" onChange={e=>setFile(e.target.files?.[0]||null)}/><small>Upload a video, JPG, PNG, WebP, GIF or PDF. You can also write a text-only lesson above.</small></label>
   {editing?.video_path&&!file&&<small>Existing lesson file is saved. Choose a new file to replace it.</small>}
   <label>Duration in minutes<input type="number" min="0" max="600" value={duration} onChange={e=>setDuration(e.target.value)}/></label>
   <label className="course-lesson-preview"><input type="checkbox" checked={preview} onChange={e=>setPreview(e.target.checked)}/> Free preview lesson (visible before enrollment)</label>
   <div className="course-lesson-actions"><button className="learn-primary" disabled={busy} onClick={()=>void save()}>{busy?<Loader2 size={16}/>:<Save size={16}/>} {editing?"Save changes":"Add lesson"}</button>{editing&&<button className="small-button" onClick={reset}>Cancel</button>}</div>
  </div>}
  {!visible.length?<p className="empty-state">{mode==="teacher"?"No lessons yet. Add your first lesson above.":"No preview lessons are available yet."}</p>:<div className="course-lesson-list">{visible.map(lesson=><article className="course-lesson-row" key={lesson.id}>
   <button className="course-lesson-open" onClick={()=>setSelected(selected===lesson.id?null:lesson.id)}><span className="course-lesson-number">{String(lesson.position).padStart(2,"0")}</span><span className="course-lesson-title"><b>{lesson.title}</b><small>{lesson.duration_minutes?lesson.duration_minutes+" min":"Lesson"} {lesson.is_preview?"· Free preview":""}</small></span>{progress.includes(lesson.id)&&<CheckCircle2 size={18} color="#21834b"/>}<span>{selected===lesson.id?"−":"+"}</span></button>
   {selected===lesson.id&&<div className="course-lesson-body">{lesson.content&&<p>{lesson.content}</p>}{lesson.video_path&&signedUrls[lesson.video_path]&&(()=>{const ext=lesson.video_path.split(".").pop()?.toLowerCase();if(["jpg","jpeg","png","webp","gif"].includes(ext||""))return <img className="course-lesson-image" src={signedUrls[lesson.video_path]} alt={lesson.title}/>;if(ext==="pdf")return <iframe className="course-lesson-pdf" src={signedUrls[lesson.video_path]} title={lesson.title}/>;return <video src={signedUrls[lesson.video_path]} controls playsInline preload="metadata"/>})()}{lesson.video_url&&lesson.is_preview&&!lesson.video_path&&<p className="create-hint">This lesson uses an older video link. The teacher can replace it with a private upload.</p>}{lesson.video_path&&!signedUrls[lesson.video_path]&&<p className="create-hint">The lesson file is unavailable or your access is not active.</p>}
    {mode==="student"&&active&&!progress.includes(lesson.id)&&<button className="small-button" onClick={()=>void markComplete(lesson)}><CheckCircle2 size={15}/> Mark complete</button>}
    {mode==="teacher"&&<div className="course-lesson-actions"><button className="small-button" onClick={()=>startEdit(lesson)}><Save size={15}/> Edit</button><button className="small-button danger-button" disabled={busy} onClick={()=>void remove(lesson)}><Trash2 size={15}/> Delete</button></div>}
   </div>}
  </article>)}</div>}
  {mode==="teacher"&&<div className="course-student-progress"><h4>Enrolled student progress</h4>{reportError&&<p className="upload-error" role="alert">{reportError}</p>}{!studentProgress.length?<p className="create-hint">No activated students in this course yet.</p>:studentProgress.map(s=><div key={s.id} className="course-student-report-card"><b>{s.name}</b><span>{s.done} of {lessons.length} lessons completed</span><progress max={Math.max(lessons.length,1)} value={s.done}/><button className="small-button" disabled={reportBusy===s.id} onClick={()=>void generateStudentReport(s.id)}>{reportBusy===s.id?<Loader2 size={14}/>:<Sparkles size={14}/>} {reportBusy===s.id?"Creating report…":"Create AI progress report"}</button>{reports[s.id]&&<div className="course-ai-progress-report"><h5>{reports[s.id].headline}</h5><p>{reports[s.id].summary}</p>{!!reports[s.id].strengths.length&&<><b>Progress strengths</b><ul>{reports[s.id].strengths.map((x,i)=><li key={i}>{x}</li>)}</ul></>}{!!reports[s.id].nextSteps.length&&<><b>Recommended next steps</b><ul>{reports[s.id].nextSteps.map((x,i)=><li key={i}>{x}</li>)}</ul></>}<small>{reports[s.id].dataNote}</small></div>}</div>)}</div>}
  {mode==="student"&&!active&&<p className="course-locked-note"><Clock size={16}/> Full lessons unlock after your enrollment is activated and any required payment is verified.</p>}
 </section>;
}
