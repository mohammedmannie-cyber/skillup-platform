import { useState, type FormEvent } from "react";
import { ArrowLeft, Camera, CheckCircle2, FileText, UserRound } from "lucide-react";
import { supabase } from "../lib/supabase";

type Props={userId:string;email:string;onBack:()=>void};
type PhotoSlot="passport"|"front"|"back";
const MAX_IMAGE=10*1024*1024;
async function makePassportPhoto(file:File):Promise<File>{
 const bitmap=await createImageBitmap(file);
 const ratio=7/9;
 let sw=bitmap.width,sh=bitmap.height,sx=0,sy=0;
 if(sw/sh>ratio){sw=sh*ratio;sx=(bitmap.width-sw)/2;}else{sh=sw/ratio;sy=(bitmap.height-sh)/2;}
 const canvas=document.createElement("canvas");canvas.width=700;canvas.height=900;
 const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Could not prepare passport photo.");
 ctx.drawImage(bitmap,sx,sy,sw,sh,0,0,700,900);bitmap.close();
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Could not prepare passport photo.")),"image/jpeg",0.9));
 return new File([blob],"passport-photo.jpg",{type:"image/jpeg"});
}
export default function TeacherApplication({userId,email,onBack}:Props){
 const [name,setName]=useState("");const [mail,setMail]=useState(email);const [country,setCountry]=useState("");const [city,setCity]=useState("");
 const [experience,setExperience]=useState("");const [portfolio,setPortfolio]=useState("");const [expertise,setExpertise]=useState("");
 const [passport,setPassport]=useState<File|null>(null);const [front,setFront]=useState<File|null>(null);const [back,setBack]=useState<File|null>(null);const [cv,setCv]=useState<File|null>(null);
 const [captureSlot,setCaptureSlot]=useState<PhotoSlot|null>(null);const [captureDraft,setCaptureDraft]=useState<File|null>(null);
 const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [success,setSuccess]=useState(false);
 const stagePhoto=async(slot:PhotoSlot,file?:File)=>{if(!file)return;setError("");if(!file.type.startsWith("image/"))return setError("Please take or choose an image.");if(file.size>MAX_IMAGE)return setError("Each photo must be 10 MB or smaller.");try{setCaptureDraft(slot==="passport"?await makePassportPhoto(file):file);setCaptureSlot(slot);}catch(e){setError(e instanceof Error?e.message:"Could not prepare photo.");}};
 const saveCapturedPhoto=()=>{if(!captureSlot||!captureDraft)return; if(captureSlot==="passport")setPassport(captureDraft);if(captureSlot==="front")setFront(captureDraft);if(captureSlot==="back")setBack(captureDraft);setCaptureDraft(null);setCaptureSlot(null);};
 const submit=async(e:FormEvent)=>{e.preventDefault();if(!supabase||!userId)return setError("Please sign in again.");if(!passport||!front||!back||!cv)return setError("Please save your passport photo, ID front, ID back and CV before submitting.");if([passport,front,back,cv].some(x=>x.size>MAX_IMAGE))return setError("Each document must be 10 MB or smaller.");setBusy(true);setError("");const uploaded:string[]=[];
 try{
  const upload=async(file:File,tag:string)=>{const ext=tag==="cv"?"pdf":(file.type==="image/jpeg"?"jpg":file.type==="image/png"?"png":"webp");const path=userId+"/"+crypto.randomUUID()+"-"+tag+"."+ext;const {error}=await supabase!.storage.from("teacher-docs").upload(path,file,{contentType:file.type,upsert:false});if(error)throw error;uploaded.push(path);return path;};
  const passportPath=await upload(passport,"passport-photo");const frontPath=await upload(front,"id-front");const backPath=await upload(back,"id-back");const cvPath=await upload(cv,"cv");
  const {error:dbError}=await supabase.from("teacher_applications").insert({user_id:userId,full_name:name.trim(),email:mail.trim(),country:country.trim(),city:city.trim(),expertise:expertise.trim(),experience:experience.trim(),portfolio_url:portfolio.trim()||null,passport_photo_path:passportPath,id_front_path:frontPath,id_back_path:backPath,cv_path:cvPath,id_document_path:frontPath,status:"pending",motivation:expertise.trim()});
  if(dbError)throw dbError;setSuccess(true);
 }catch(err){if(uploaded.length)await supabase.storage.from("teacher-docs").remove(uploaded);setError(err instanceof Error?err.message:"Could not submit application.");}finally{setBusy(false);}};
 const photoStep=(slot:PhotoSlot,title:string,file:File|null,help:string)=> <div className="teacher-photo-step"><div className="teacher-photo-heading"><Camera size={19}/><div><b>{title}</b><small>{help}</small></div>{file&&<CheckCircle2 className="teacher-photo-check" size={20}/>}</div><label className={slot==="passport"?"teacher-passport-frame":"teacher-id-frame"}>{file?"Photo saved — tap to retake":"Tap to take photo"}<input type="file" accept="image/*" capture={slot==="passport"?"user":"environment"} onChange={e=>void stagePhoto(slot,e.target.files?.[0])}/></label>{file&&<small className="teacher-file-saved">{file.name} · saved for application</small>}</div>;
 return <section className="page-section teacher-application"><button className="back-button" type="button" onClick={onBack}><ArrowLeft size={18}/> Back to profile</button><span className="eyebrow">JOIN OUR TEACHERS</span><h1 className="page-title">Teacher <em>verification.</em></h1>{success?<p className="teacher-success" role="status">Application submitted. Your documents are securely waiting for admin review.</p>:<form className="teacher-form" onSubmit={submit}>
 <h2>Personal information</h2><label>Full legal name<input required value={name} onChange={e=>setName(e.target.value)} autoComplete="name"/></label><label>Email<input required type="email" value={mail} onChange={e=>setMail(e.target.value)} autoComplete="email"/></label><label>Country<input required value={country} onChange={e=>setCountry(e.target.value)} placeholder="Your country"/></label><label>City / location<input required value={city} onChange={e=>setCity(e.target.value)} placeholder="Your city"/></label>
 <h2>Professional information</h2><label>Area of expertise<input required value={expertise} onChange={e=>setExpertise(e.target.value)} placeholder="e.g. Coding, Design, Business"/></label><label>Years and details of experience<textarea required value={experience} onChange={e=>setExperience(e.target.value)} rows={4} placeholder="How many years have you worked or taught in this field?"/></label><label>Portfolio link (optional)<input type="url" value={portfolio} onChange={e=>setPortfolio(e.target.value)} placeholder="https://"/></label>
 <h2>Identity photos and CV</h2><p className="teacher-document-note">Take each photo separately. After each photo, press Save photo before moving to the next step. Your ID and CV are private and only available to authorized administrators.</p>
 {photoStep("passport","1. Passport-size profile photo",passport,"Front-facing photo, automatically cropped to portrait proportions")}
 {photoStep("front","2. ID card — front side",front,"Photograph the front of your national ID or passport identity page")}
 {photoStep("back","3. ID card — back side",back,"Photograph the back of your national ID card")}
 <label className="teacher-cv-upload"><FileText/> 4. Upload your CV (PDF, max 10 MB)<input required type="file" accept="application/pdf,.pdf" onChange={e=>setCv(e.target.files?.[0]||null)}/>{cv&&<small>CV saved for application: {cv.name}</small>}</label>
 {captureSlot&&captureDraft&&<div className="teacher-capture-confirm"><p><b>Photo captured.</b> Save it to continue.</p><button type="button" className="button gold-button" onClick={saveCapturedPhoto}>Save photo</button><button type="button" onClick={()=>{setCaptureDraft(null);setCaptureSlot(null);}}>Retake / cancel</button></div>}
 {error&&<p className="upload-error" role="alert">{error}</p>}<button className="button gold-button" disabled={busy||!!captureDraft}>{busy?"Uploading documents securely...":"Submit teacher application"}</button>
 </form>}</section>;
}
