import { useEffect, useRef, useState } from "react";
import AgoraRTC, { type IAgoraRTCClient, type ICameraVideoTrack, type IMicrophoneAudioTrack, type IAgoraRTCRemoteUser } from "agora-rtc-sdk-ng";
import { supabase } from "../lib/supabase";
import { CalendarDays, Video, VideoOff, Mic, MicOff, PhoneOff, Clock, UserRound, RefreshCw, Trash2 } from "lucide-react";

type Props={userId:string};
type Session=any;
type Booking=any;

export default function LiveClassroom({userId}:Props){
 const [sessions,setSessions]=useState<Session[]>([]);
 const [teacherCourses,setTeacherCourses]=useState<any[]>([]);
 const [courseTitles,setCourseTitles]=useState<Record<string,string>>({});
 const [activeCourseIds,setActiveCourseIds]=useState<string[]>([]);
 const [selectedCourseId,setSelectedCourseId]=useState("");
 const [bookings,setBookings]=useState<Booking[]>([]);
 const [profiles,setProfiles]=useState<Record<string,any>>({});
 const [title,setTitle]=useState("");
 const [description,setDescription]=useState("");
 const [start,setStart]=useState("");
 const [duration,setDuration]=useState("30");
 const [price,setPrice]=useState("0");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [activeBooking,setActiveBooking]=useState<Booking|null>(null);
 const [joining,setJoining]=useState(false);
 const [joined,setJoined]=useState(false);
 const [muted,setMuted]=useState(false);
 const [cameraOff,setCameraOff]=useState(false);
 const [switchingCamera,setSwitchingCamera]=useState(false);
 const [cameraFacing,setCameraFacing]=useState<"user"|"environment">("user");
 const [remoteCount,setRemoteCount]=useState(0);
 const [sessionType,setSessionType]=useState<"one_to_one"|"group_class">("one_to_one");
 const [maxStudents,setMaxStudents]=useState("5");
 const [teacherApproved,setTeacherApproved]=useState(false);
 const [approvalChecked,setApprovalChecked]=useState(false);
 const clientRef=useRef<IAgoraRTCClient|null>(null);
 const audioRef=useRef<IMicrophoneAudioTrack|null>(null);
 const videoRef=useRef<ICameraVideoTrack|null>(null);
 const localEl=useRef<HTMLDivElement|null>(null);
 const remoteEl=useRef<HTMLDivElement|null>(null);
 const busyRef=useRef(false);
 const localPreviewStartedRef=useRef(false);

 const load=async()=>{
  if(!supabase)return;
  const [s,b,a,tc,ce]=await Promise.all([
   supabase.from("live_lesson_sessions").select("id,teacher_id,course_id,title,description,scheduled_start,duration_minutes,price_cents,currency,status,session_type,max_students").in("status",["scheduled","booked","in_progress","completed","cancelled"]).order("scheduled_start",{ascending:true}).limit(200),
   supabase.from("live_lesson_bookings").select("id,session_id,teacher_id,learner_id,status,payment_status,amount_cents,currency,created_at").or("teacher_id.eq."+userId+",learner_id.eq."+userId).order("created_at",{ascending:false}).limit(200),
   supabase.from("teacher_applications").select("status").eq("user_id",userId).order("created_at",{ascending:false}).limit(1).maybeSingle(),
   supabase.from("courses").select("id,title").eq("teacher_id",userId).eq("status","published").order("title"),
   supabase.from("course_enrollments").select("course_id").eq("student_id",userId).eq("status","active").or("access_expires_at.is.null,access_expires_at.gt."+new Date().toISOString())
  ]);
  setTeacherApproved(a.data?.status==="approved");setApprovalChecked(true);
  setTeacherCourses(tc.data||[]);
  const enrolledIds=Array.from(new Set((ce.data||[]).map((row:any)=>row.course_id)));
  setActiveCourseIds(enrolledIds);
  const titleRows=[...(tc.data||[])];
  if(enrolledIds.length){const {data:enrolledCourses}=await supabase.from("courses").select("id,title").in("id",enrolledIds);titleRows.push(...(enrolledCourses||[]));}
  setCourseTitles(Object.fromEntries(titleRows.map((row:any)=>[row.id,row.title])));
  if(s.error)setError(s.error.message);else setSessions(s.data||[]);
  if(b.error)setError(b.error.message);else setBookings(b.data||[]);
  const ids=Array.from(new Set([...(s.data||[]).map((x:any)=>x.teacher_id),...(b.data||[]).flatMap((x:any)=>[x.teacher_id,x.learner_id])]));
  if(ids.length){const {data}=await supabase.from("profiles").select("id,full_name,avatar_url").in("id",ids);setProfiles(Object.fromEntries((data||[]).map((x:any)=>[x.id,x])));}
 };
 useEffect(()=>{void load();return()=>{void cleanup(false)};},[userId]);

 const cleanup=async(callLeave:boolean)=>{
  const c=clientRef.current;clientRef.current=null;
  try{if(c&&c.connectionState!=="DISCONNECTED")await c.leave();}catch{}
  try{audioRef.current?.close();}catch{} audioRef.current=null;
  try{videoRef.current?.close();}catch{} videoRef.current=null;
  if(localEl.current)localEl.current.innerHTML="";
  if(remoteEl.current)remoteEl.current.innerHTML="";
  setRemoteCount(0);setJoined(false);setMuted(false);setCameraOff(false);setCameraFacing("user");localPreviewStartedRef.current=false;
  if(callLeave&&supabase&&activeBooking){const {error:e}=await supabase.rpc("leave_live_lesson",{p_booking_id:activeBooking.id});if(e)setError(e.message);await load();}
 };
 const join=async(booking:Booking)=>{
  if(!supabase||busyRef.current)return;
  busyRef.current=true;setJoining(true);setError("");setNotice("");
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw new Error("Camera and microphone access requires a supported browser and HTTPS.");
   const {data:tokenData,error:tokenError}=await supabase.functions.invoke("agora-token",{body:{bookingId:booking.id}});
   if(tokenError){
    console.error("AGORA TOKEN EDGE ERROR:",tokenError);
    let edgeMessage=tokenError.message||"The classroom service rejected the request.";
    const responseContext=(tokenError as any).context;
    if(responseContext&&typeof responseContext.json==="function"){
     try{
      const payload=await responseContext.json();
      if(typeof payload?.error==="string")edgeMessage=payload.error;
     }catch{/* Keep the SDK error message when the response is not JSON. */}
    }
    throw new Error(edgeMessage);
   }
   if(!tokenData?.appId||!tokenData?.channel||!tokenData?.token||!tokenData?.uid)throw new Error(tokenData?.error||"Could not get secure classroom access.");
   const client=AgoraRTC.createClient({mode:"rtc",codec:"vp8"});clientRef.current=client;
   client.on("user-published",async(user:IAgoraRTCRemoteUser,mediaType)=>{
    await client.subscribe(user,mediaType);
    if(mediaType==="video"&&user.videoTrack&&remoteEl.current){
     const existing=remoteEl.current.querySelector(`[data-agora-uid="${String(user.uid)}"]`);
     if(!existing){const node=document.createElement("div");node.className="live-video-player";node.setAttribute("data-agora-uid",String(user.uid));node.style.minHeight="150px";node.style.width="100%";remoteEl.current.appendChild(node);user.videoTrack.play(node);setRemoteCount(remoteEl.current.children.length);}
    }
    if(mediaType==="audio")user.audioTrack?.play();
   });
   client.on("user-unpublished",(user,mediaType)=>{if(mediaType==="video"&&remoteEl.current){remoteEl.current.querySelector(`[data-agora-uid="${String(user.uid)}"]`)?.remove();setRemoteCount(remoteEl.current.children.length);}});
   client.on("user-left",(user)=>{if(remoteEl.current){remoteEl.current.querySelector(`[data-agora-uid="${String(user.uid)}"]`)?.remove();setRemoteCount(remoteEl.current.children.length);}});
   await client.join(tokenData.appId,tokenData.channel,tokenData.token,tokenData.uid);
   const [audio,video]=await AgoraRTC.createMicrophoneAndCameraTracks({}, {facingMode:"user"});
   audioRef.current=audio;videoRef.current=video;
   await client.publish([audio,video]);
   // The local preview element is rendered only after joined becomes true.
   // Playback is started by the effect below once that element exists.
   setActiveBooking(booking);setJoined(true);setNotice("You are in the classroom. Waiting for the other person to join.");
  }catch(e){await cleanup(false);setError(e instanceof Error?e.message:"Could not join the live classroom. Check your connection and permissions.");}
  finally{setJoining(false);busyRef.current=false;}
 };
 useEffect(()=>{
  if(!joined||!videoRef.current||!localEl.current||localPreviewStartedRef.current)return;
  const stage=localEl.current;
  stage.innerHTML="";
  localPreviewStartedRef.current=true;
  try{videoRef.current.play(stage);}catch(e){localPreviewStartedRef.current=false;setError(e instanceof Error?e.message:"Could not display your camera preview.");}
 },[joined]);
 const toggleMic=async()=>{if(!audioRef.current)return;const next=!muted;await audioRef.current.setEnabled(!next);setMuted(next);};
 const toggleCamera=async()=>{if(!videoRef.current)return;const next=!cameraOff;await videoRef.current.setEnabled(!next);setCameraOff(next);};
 const switchCamera=async()=>{
  const track=videoRef.current;
  if(!track||switchingCamera||cameraOff)return;
  const nextFacing: "user"|"environment"=cameraFacing==="user"?"environment":"user";
  setSwitchingCamera(true);setError("");setNotice("");
  try{
   // Use facingMode directly: iOS Safari can expose camera IDs inconsistently.
   // Agora Web SDK 4.19+ supports { facingMode: "user" | "environment" }.
   await track.setDevice({facingMode:nextFacing});
   setCameraFacing(nextFacing);
   setNotice(nextFacing==="environment"?"Back camera on.":"Front camera on.");
  }catch(e){
   console.error("SKILLUP camera switch failed:",e);
   setError(e instanceof Error?e.message:"Could not switch camera on this iPhone. Please check Safari camera permission.");
  }finally{setSwitchingCamera(false);}
 };
 const leave=async()=>{await cleanup(true);setActiveBooking(null);setNotice("You left the classroom.");};
 const createSession=async()=>{
  if(!supabase||busy)return;
  if(!title.trim()||!start){setError("Add a lesson title and scheduled time.");return;}
  const when=new Date(start);
  if(Number.isNaN(when.getTime())||when.getTime()<=Date.now()){setError("Choose a future date and time.");return;}
  setBusy(true);setError("");setNotice("");
  if(sessionType==="group_class"&&!selectedCourseId){setError("Choose the course this group class belongs to.");return;}
  const cents=sessionType==="group_class"?0:Math.max(0,Math.round(Number(price||0)*100));
  const {error:e}=await supabase.from("live_lesson_sessions").insert({teacher_id:userId,course_id:sessionType==="group_class"?selectedCourseId:null,session_type:sessionType,title:title.trim(),description:description.trim()||null,scheduled_start:when.toISOString(),duration_minutes:Number(duration),price_cents:cents,currency:"USD",status:"scheduled",max_students:sessionType==="one_to_one"?1:Number(maxStudents)});
  if(e)setError(e.message);else{setTitle("");setDescription("");setStart("");setPrice("0");setSessionType("one_to_one");setSelectedCourseId("");setMaxStudents("5");setNotice("Your live lesson is published.");await load();}
  setBusy(false);
 };
 const deleteSession=async(session:Session)=>{\n  if(!supabase||session.teacher_id!==userId||session.status!=="scheduled"||new Date(session.scheduled_start).getTime()<=Date.now()||bookings.some(b=>b.session_id===session.id))return;\n  if(!window.confirm("Delete this upcoming live lesson? This cannot be undone."))return;\n  setBusy(true);setError("");setNotice("");\n  const {error:e}=await supabase.from("live_lesson_sessions").delete().eq("id",session.id).eq("teacher_id",userId).eq("status","scheduled");\n  if(e)setError(e.message);else{setSessions(old=>old.filter(x=>x.id!==session.id));setNotice("Live lesson deleted.");}\n  setBusy(false);\n };\n const book=async(session:Session)=>{
  if(!supabase||busy)return;setBusy(true);setError("");setNotice("");
  const {error:e}=await supabase.rpc("book_live_lesson",{p_session_id:session.id});
  if(e)setError(e.message);else{setNotice(Number(session.price_cents||0)===0?"Free booking confirmed. You can join when the class is live.":"Booking created. Follow the payment instructions shown in your booking.");await load();}
  setBusy(false);
 };
 const submitPayment=async(booking:Booking)=>{
  if(!supabase)return;const ref=window.prompt("Enter your payment reference after paying the teacher:");
  if(!ref?.trim())return;
  const {error:e}=await supabase.rpc("submit_live_lesson_payment_reference",{p_booking_id:booking.id,p_payment_reference:ref.trim()});
  if(e)setError(e.message);else{setNotice("Payment reference submitted for admin review.");await load();}
 };
 const now=Date.now();
 const isGroupClassVisible=(s:Session)=>{
  if(s.session_type!=="group_class")return false;
  const startAt=new Date(s.scheduled_start).getTime();
  const endAt=startAt+Number(s.duration_minutes||0)*60*1000;
  // Keep a class visible from its scheduled start until its duration ends.
  return ["scheduled","booked","in_progress"].includes(s.status)&&endAt>now;
 };
 return <div className="live-classroom">
  {activeBooking&&joined?<div className="live-room">
   <div className="live-room-heading"><div><span className="live-room-status"><i/> {sessions.find(s=>s.id===activeBooking.session_id)?.session_type==="group_class"?"LIVE GROUP CLASS":"LIVE ONE-TO-ONE"}</span><h2>{sessions.find(s=>s.id===activeBooking.session_id)?.title||"Live lesson"}</h2><small>{sessions.find(s=>s.id===activeBooking.session_id)?.session_type==="group_class"?"Group classroom · Multiple learners can join":"Private one-to-one classroom"}</small></div><span className="live-room-duration"><Clock size={15}/> Secure Agora call</span></div>
   <div className="live-video-grid"><div className="live-video-card"><div className="live-video-label">You</div><div className="live-video-stage" ref={localEl}/></div><div className="live-video-card"><div className="live-video-label">{remoteCount>0?`${remoteCount} participant${remoteCount===1?"":"s"} on camera`:"Waiting for other participants"}</div><div className="live-video-stage" ref={remoteEl} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:8}}>{remoteCount===0&&<div className="live-waiting"><UserRound size={34}/><span>Other participants will appear here.</span></div>}</div></div></div>
   <div className="live-controls"><button onClick={()=>void toggleMic()}>{muted?<MicOff/>:<Mic/>}{muted?"Unmute":"Mute"}</button><button onClick={()=>void toggleCamera()}>{cameraOff?<VideoOff/>:<Video/>}{cameraOff?"Camera on":"Camera off"}</button><button onClick={()=>void switchCamera()} disabled={switchingCamera||cameraOff}><RefreshCw size={17}/>{switchingCamera?"Switching…":"Switch camera"}</button><button className="live-leave" onClick={()=>void leave()}><PhoneOff/> Leave class</button></div>
  </div>:<>
   <div className="live-intro"><div><span className="eyebrow">SKILLUP LIVE</span><h2>Live lessons</h2><p>Book a private lesson or join a group class with a teacher in the SKILLUP classroom.</p></div><div className="live-intro-icon"><Video size={34}/></div></div>
   {teacherApproved&&<div className="live-create-panel"><h3><CalendarDays size={19}/> Offer a live lesson</h3><p>Approved teachers can schedule private lessons or group classes for an existing course. Course group classes are included in active student enrollment at no extra charge.</p>
    <div className="live-form-grid"><label>Lesson type<select value={sessionType} onChange={e=>setSessionType(e.target.value as "one_to_one"|"group_class")}><option value="one_to_one">Private one-to-one</option><option value="group_class">Course group class (included)</option></select></label>{sessionType==="group_class"&&<label>Course<select required value={selectedCourseId} onChange={e=>setSelectedCourseId(e.target.value)}><option value="">Choose your published course</option>{teacherCourses.map((course:any)=><option key={course.id} value={course.id}>{course.title}</option>)}</select></label>}{sessionType==="group_class"&&<label>Maximum learners<select value={maxStudents} onChange={e=>setMaxStudents(e.target.value)}>{["2","3","4","5","8","10","15","20","30","50","100"].map(n=><option key={n} value={n}>{n} learners</option>)}</select></label>}<label>Lesson title<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. English speaking practice"/></label><label>Start date and time<input type="datetime-local" value={start} onChange={e=>setStart(e.target.value)} min={new Date(Date.now()+60000).toISOString().slice(0,16)}/></label><label>Duration<select value={duration} onChange={e=>setDuration(e.target.value)}><option value="15">15 minutes</option><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">60 minutes</option><option value="90">90 minutes</option><option value="120">120 minutes</option><option value="180">180 minutes</option></select></label>{sessionType==="one_to_one"?<label>Private lesson price (USD)<input type="number" min="0" step="0.01" value={price} onChange={e=>setPrice(e.target.value)}/></label>:<label>Student price<input value="Included with course — no extra payment" readOnly/></label>}</div>
    <label className="live-description">Lesson description<textarea value={description} onChange={e=>setDescription(e.target.value)} placeholder="What will the student learn?"/></label><button className="learn-primary" disabled={busy} onClick={()=>void createSession()}>{busy?"Publishing…":"Publish lesson"}</button>
   </div>}
   {!teacherApproved&&approvalChecked&&<div className="live-create-panel"><h3>Teacher approval required</h3><p>Only approved SKILLUP teachers can publish live lessons. You can still browse and book available classes.</p></div>}
   {teacherApproved&&<><div className="live-section-heading"><h3>Your published lessons</h3><button onClick={()=>void load()}>Refresh</button></div>
   <div className="live-session-list">{sessions.filter(s=>s.teacher_id===userId).map(s=><article className="live-session-card" key={s.id}><div className="live-teacher-avatar"><Video/></div><div className="live-session-info"><b>{s.title}</b><span>{s.session_type==="group_class"?"Group class":"One-to-one"} · {s.status.replaceAll("_"," ")} · up to {s.max_students} learners</span><small><CalendarDays size={14}/> {new Date(s.scheduled_start).toLocaleString()} · {s.duration_minutes} min</small></div><div className="live-session-price">{s.price_cents?((s.price_cents/100).toFixed(2)+" "+(s.currency||"USD")):"Free"}{s.status==="scheduled"&&new Date(s.scheduled_start).getTime()>now&&!bookings.some(b=>b.session_id===s.id)&&<button className="danger-button" disabled={busy} onClick={()=>void deleteSession(s)}><Trash2 size={14}/> Delete</button>}</div></article>)}{!sessions.some(s=>s.teacher_id===userId)&&<p className="learn-empty">You have not published a lesson yet.</p>}</div></>}
   <div className="live-section-heading"><h3>👥 Group Classes</h3><button onClick={()=>void load()}>Refresh</button></div>
   <p className="live-section-help">Group classes belonging to your active courses are included in your enrollment. You never pay again to join these classes.</p>
   <div className="live-session-list">{sessions.filter(s=>s.teacher_id!==userId&&isGroupClassVisible(s)&&!!s.course_id&&activeCourseIds.includes(s.course_id)).map(s=><article className="live-session-card group-class-card" key={s.id}><div className="live-teacher-avatar"><UserRound/></div><div className="live-session-info"><b>{s.title}</b><span>{profiles[s.teacher_id]?.full_name||"SKILLUP teacher"} · {courseTitles[s.course_id]||"Your enrolled course"} · Included with course · Up to {s.max_students} learners</span><small><CalendarDays size={14}/> {new Date(s.scheduled_start).toLocaleString()} · {s.duration_minutes} min</small></div><div className="live-session-price"><span className="included-course-label">Included · No extra payment</span><button disabled={busy} onClick={()=>void book(s)}>Reserve free place</button></div></article>)}{!sessions.some(s=>s.teacher_id!==userId&&isGroupClassVisible(s)&&!!s.course_id&&activeCourseIds.includes(s.course_id))&&<p className="learn-empty">No group classes are available yet. Check again later, or ask a teacher to publish one.</p>}</div>
   <div className="live-section-heading"><h3>🔒 Private One-to-One Lessons</h3><button onClick={()=>void load()}>Refresh</button></div>
   <div className="live-session-list">{sessions.filter(s=>s.teacher_id!==userId&&s.session_type==="one_to_one"&&["scheduled","booked"].includes(s.status)&&new Date(s.scheduled_start).getTime()>now).map(s=><article className="live-session-card" key={s.id}><div className="live-teacher-avatar">{(profiles[s.teacher_id]?.full_name||"T").slice(0,1).toUpperCase()}</div><div className="live-session-info"><b>{s.title}</b><span>{profiles[s.teacher_id]?.full_name||"SKILLUP teacher"} · Private lesson</span><small><CalendarDays size={14}/> {new Date(s.scheduled_start).toLocaleString()} · {s.duration_minutes} min</small></div><div className="live-session-price">{s.price_cents?((s.price_cents/100).toFixed(2)+" "+(s.currency||"USD")):"Free"}<button disabled={busy} onClick={()=>void book(s)}>Book private lesson</button></div></article>)}{!sessions.some(s=>s.teacher_id!==userId&&s.session_type==="one_to_one"&&["scheduled","booked"].includes(s.status)&&new Date(s.scheduled_start).getTime()>now)&&<p className="learn-empty">No private lessons are available yet.</p>}</div>
   <div className="live-section-heading"><h3>Your bookings & lesson history</h3><button onClick={()=>void load()}>Refresh</button></div>
   {([["Upcoming",bookings.filter(b=>{if(b.status!=="confirmed")return false;const lesson=sessions.find(s=>s.id===b.session_id);if(!lesson)return false;const startAt=new Date(lesson.scheduled_start).getTime();const endAt=startAt+Number(lesson.duration_minutes||0)*60000;return endAt>now;})],["Payment pending",bookings.filter(b=>b.status==="awaiting_payment")],["Completed",bookings.filter(b=>b.status==="completed")],["Cancelled / not completed",bookings.filter(b=>["cancelled","no_show"].includes(b.status))]] as [string,Booking[]][]).map(([heading,items])=><section className="live-booking-history" key={heading}><h4>{heading} ({items.length})</h4><div className="live-session-list">{items.map(b=>{const lesson=sessions.find(s=>s.id===b.session_id);return <article className="live-session-card" key={b.id}><div className="live-teacher-avatar"><UserRound/></div><div className="live-session-info"><b>{lesson?.title||"Live lesson"}</b><span>{b.teacher_id===userId?"Teacher":"Learner"} · {b.status.replaceAll("_"," ")} · payment {b.payment_status.replaceAll("_"," ")}</span><small>{lesson?.scheduled_start?new Date(lesson.scheduled_start).toLocaleString():"Date unavailable"} · Booking {b.id.slice(0,8).toUpperCase()}</small></div><div className="live-session-price">{b.amount_cents?((b.amount_cents/100).toFixed(2)+" "+(b.currency||"USD")):"Free"}{b.payment_status==="pending"&&b.learner_id===userId&&<button onClick={()=>void submitPayment(b)}>Submit payment ref</button>}{b.status==="confirmed"&&lesson&&new Date(lesson.scheduled_start).getTime()<=now&&new Date(lesson.scheduled_start).getTime()+Number(lesson.duration_minutes)*60000>now&&<button disabled={joining||busy} onClick={()=>void join(b)}>{joining?"Joining…":lesson.session_type==="group_class"?"Join group classroom":"Join private classroom"}</button>}</div></article>})}{!items.length&&<p className="learn-empty">No {heading.toLowerCase()} yet.</p>}</div></section>)}
  </>}
  {error&&<p className="upload-error">{error}</p>}{notice&&<p className="live-notice">{notice}</p>}
 </div>;
}
