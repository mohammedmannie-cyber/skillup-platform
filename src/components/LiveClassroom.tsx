import { useEffect, useRef, useState } from "react";
import AgoraRTC, { type IAgoraRTCClient, type ICameraVideoTrack, type IMicrophoneAudioTrack, type IAgoraRTCRemoteUser } from "agora-rtc-sdk-ng";
import { supabase } from "../lib/supabase";
import { CalendarDays, Video, VideoOff, Mic, MicOff, PhoneOff, Clock, UserRound, RefreshCw } from "lucide-react";

type Props={userId:string};
type Session=any;
type Booking=any;

export default function LiveClassroom({userId}:Props){
 const [sessions,setSessions]=useState<Session[]>([]);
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
 const [remotePresent,setRemotePresent]=useState(false);
 const clientRef=useRef<IAgoraRTCClient|null>(null);
 const audioRef=useRef<IMicrophoneAudioTrack|null>(null);
 const videoRef=useRef<ICameraVideoTrack|null>(null);
 const localEl=useRef<HTMLDivElement|null>(null);
 const remoteEl=useRef<HTMLDivElement|null>(null);
 const busyRef=useRef(false);
 const localPreviewStartedRef=useRef(false);

 const load=async()=>{
  if(!supabase)return;
  const [s,b]=await Promise.all([
   supabase.from("live_lesson_sessions").select("id,teacher_id,title,description,scheduled_start,duration_minutes,price_cents,currency,status,session_type,max_students").eq("session_type","one_to_one").in("status",["scheduled","booked","in_progress"]).gte("scheduled_start",new Date(Date.now()-24*60*60*1000).toISOString()).order("scheduled_start",{ascending:true}).limit(40),
   supabase.from("live_lesson_bookings").select("id,session_id,teacher_id,learner_id,status,payment_status,amount_cents,currency,created_at").or("teacher_id.eq."+userId+",learner_id.eq."+userId).order("created_at",{ascending:false}).limit(30)
  ]);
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
  setRemotePresent(false);setJoined(false);setMuted(false);setCameraOff(false);setCameraFacing("user");localPreviewStartedRef.current=false;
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
    if(mediaType==="video"&&user.videoTrack&&remoteEl.current){remoteEl.current.innerHTML="";const node=document.createElement("div");node.className="live-video-player";remoteEl.current.appendChild(node);user.videoTrack.play(node);setRemotePresent(true);}
    if(mediaType==="audio")user.audioTrack?.play();
   });
   client.on("user-unpublished",(_user,mediaType)=>{if(mediaType==="video"){if(remoteEl.current)remoteEl.current.innerHTML="";setRemotePresent(false);}});
   client.on("user-left",()=>{if(remoteEl.current)remoteEl.current.innerHTML="";setRemotePresent(false);});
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
 useEffect(()=>{\n  if(!joined||!videoRef.current||!localEl.current||localPreviewStartedRef.current)return;\n  const stage=localEl.current;\n  stage.innerHTML="";\n  localPreviewStartedRef.current=true;\n  try{videoRef.current.play(stage);}catch(e){localPreviewStartedRef.current=false;setError(e instanceof Error?e.message:"Could not display your camera preview.");}\n },[joined]);\n const toggleMic=async()=>{if(!audioRef.current)return;const next=!muted;await audioRef.current.setEnabled(!next);setMuted(next);};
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
  const cents=Math.max(0,Math.round(Number(price||0)*100));
  const {error:e}=await supabase.from("live_lesson_sessions").insert({teacher_id:userId,session_type:"one_to_one",title:title.trim(),description:description.trim()||null,scheduled_start:when.toISOString(),duration_minutes:Number(duration),price_cents:cents,currency:"USD",status:"scheduled",max_students:1});
  if(e)setError(e.message);else{setTitle("");setDescription("");setStart("");setPrice("0");setNotice("Your one-to-one lesson is published.");await load();}
  setBusy(false);
 };
 const book=async(session:Session)=>{
  if(!supabase||busy)return;setBusy(true);setError("");setNotice("");
  const {error:e}=await supabase.rpc("book_live_lesson",{p_session_id:session.id});
  if(e)setError(e.message);else{setNotice("Booking created. Follow the payment instructions shown in your booking.");await load();}
  setBusy(false);
 };
 const submitPayment=async(booking:Booking)=>{
  if(!supabase)return;const ref=window.prompt("Enter your payment reference after paying the teacher:");
  if(!ref?.trim())return;
  const {error:e}=await supabase.rpc("submit_live_lesson_payment_reference",{p_booking_id:booking.id,p_payment_reference:ref.trim()});
  if(e)setError(e.message);else{setNotice("Payment reference submitted for admin review.");await load();}
 };
 const now=Date.now();
 return <div className="live-classroom">
  {activeBooking&&joined?<div className="live-room">
   <div className="live-room-heading"><div><span className="live-room-status"><i/> LIVE CLASSROOM</span><h2>{activeBooking.session?.title||"One-to-one lesson"}</h2></div><span className="live-room-duration"><Clock size={15}/> Secure Agora call</span></div>
   <div className="live-video-grid"><div className="live-video-card"><div className="live-video-label">You</div><div className="live-video-stage" ref={localEl}/></div><div className="live-video-card"><div className="live-video-label">{remotePresent?"Teacher / Student":"Waiting for the other participant"}</div><div className="live-video-stage" ref={remoteEl}>{!remotePresent&&<div className="live-waiting"><UserRound size={34}/><span>They will appear here when they join.</span></div>}</div></div></div>
   <div className="live-controls"><button onClick={()=>void toggleMic()}>{muted?<MicOff/>:<Mic/>}{muted?"Unmute":"Mute"}</button><button onClick={()=>void toggleCamera()}>{cameraOff?<VideoOff/>:<Video/>}{cameraOff?"Camera on":"Camera off"}</button><button onClick={()=>void switchCamera()} disabled={switchingCamera||cameraOff}><RefreshCw size={17}/>{switchingCamera?"Switching…":"Switch camera"}</button><button className="live-leave" onClick={()=>void leave()}><PhoneOff/> Leave class</button></div>
  </div>:<>
   <div className="live-intro"><div><span className="eyebrow">SKILLUP LIVE</span><h2>One-to-one lessons</h2><p>Book a private lesson with a teacher and meet face-to-face in the SKILLUP classroom.</p></div><div className="live-intro-icon"><Video size={34}/></div></div>
   <div className="live-create-panel"><h3><CalendarDays size={19}/> Offer a private lesson</h3><p>Approved teachers can publish a scheduled one-to-one lesson.</p>
    <div className="live-form-grid"><label>Lesson title<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. English speaking practice"/></label><label>Start date and time<input type="datetime-local" value={start} onChange={e=>setStart(e.target.value)} min={new Date(Date.now()+60000).toISOString().slice(0,16)}/></label><label>Duration<select value={duration} onChange={e=>setDuration(e.target.value)}><option value="15">15 minutes</option><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">60 minutes</option><option value="90">90 minutes</option><option value="120">120 minutes</option><option value="180">180 minutes</option></select></label><label>Price (USD)<input type="number" min="0" step="0.01" value={price} onChange={e=>setPrice(e.target.value)}/></label></div>
    <label className="live-description">Lesson description<textarea value={description} onChange={e=>setDescription(e.target.value)} placeholder="What will the student learn?"/></label><button className="learn-primary" disabled={busy} onClick={()=>void createSession()}>{busy?"Publishing…":"Publish lesson"}</button>
   </div>
   <div className="live-section-heading"><h3>Your published lessons</h3><button onClick={()=>void load()}>Refresh</button></div>
   <div className="live-session-list">{sessions.filter(s=>s.teacher_id===userId).map(s=><article className="live-session-card" key={s.id}><div className="live-teacher-avatar"><Video/></div><div className="live-session-info"><b>{s.title}</b><span>Your lesson · {s.status.replaceAll("_"," ")}</span><small><CalendarDays size={14}/> {new Date(s.scheduled_start).toLocaleString()} · {s.duration_minutes} min</small></div><div className="live-session-price">{s.price_cents?((s.price_cents/100).toFixed(2)+" "+(s.currency||"USD")):"Free"}</div></article>)}{!sessions.some(s=>s.teacher_id===userId)&&<p className="learn-empty">You have not published a lesson yet.</p>}</div>
   <div className="live-section-heading"><h3>Available private lessons</h3><button onClick={()=>void load()}>Refresh</button></div>
   <div className="live-session-list">{sessions.filter(s=>s.teacher_id!==userId&&s.status==="scheduled"&&new Date(s.scheduled_start).getTime()>now).map(s=><article className="live-session-card" key={s.id}><div className="live-teacher-avatar">{(profiles[s.teacher_id]?.full_name||"T").slice(0,1).toUpperCase()}</div><div className="live-session-info"><b>{s.title}</b><span>{profiles[s.teacher_id]?.full_name||"SKILLUP teacher"}</span><small><CalendarDays size={14}/> {new Date(s.scheduled_start).toLocaleString()} · {s.duration_minutes} min</small></div><div className="live-session-price">{s.price_cents?((s.price_cents/100).toFixed(2)+" "+(s.currency||"USD")):"Free"}<button disabled={busy} onClick={()=>void book(s)}>Book lesson</button></div></article>)}{!sessions.some(s=>s.teacher_id!==userId&&s.status==="scheduled"&&new Date(s.scheduled_start).getTime()>now)&&<p className="learn-empty">No available one-to-one lessons yet. Teachers can publish the first lesson above.</p>}</div>
   <div className="live-section-heading"><h3>Your bookings</h3><button onClick={()=>void load()}>Refresh</button></div>
   <div className="live-session-list">{bookings.map(b=><article className="live-session-card" key={b.id}><div className="live-teacher-avatar"><UserRound/></div><div className="live-session-info"><b>{b.teacher_id===userId?"Your lesson":"Your booked lesson"}</b><span>{b.status.replaceAll("_"," ")} · payment {b.payment_status.replaceAll("_"," ")}</span><small>Booking reference: {b.id.slice(0,8).toUpperCase()}</small></div><div className="live-session-price">{b.amount_cents?((b.amount_cents/100).toFixed(2)+" "+(b.currency||"USD")):"Free"}{b.payment_status==="pending"&&b.learner_id===userId&&<button onClick={()=>void submitPayment(b)}>Submit payment ref</button>}{b.status==="confirmed"&&<button disabled={joining||busy} onClick={()=>void join(b)}>{joining?"Joining…":"Join classroom"}</button>}</div></article>)}{!bookings.length&&<p className="learn-empty">Your confirmed lessons and booking requests will appear here.</p>}</div>
  </>}
  {error&&<p className="upload-error">{error}</p>}{notice&&<p className="live-notice">{notice}</p>}
 </div>;
}
