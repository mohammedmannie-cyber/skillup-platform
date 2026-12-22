import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Camera, CheckCircle2, Film, Plus, UploadCloud, X } from "lucide-react";
import { supabase } from "../lib/supabase";

type Props = { userId: string; onBack: () => void; onPosted: () => void };

export default function VideoUpload({ userId, onBack, onPosted }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const galleryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const previewUrl = useMemo(() => file ? URL.createObjectURL(file) : "", [file]);

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const choose = (picked?: File) => {
    setError(""); setMessage("");
    if (!picked) return;
    if (!picked.type.startsWith("video/")) { setError("Please select a video file."); return; }
    if (picked.size > 50 * 1024 * 1024) { setError("Video must be 50 MB or smaller."); return; }
    setFile(picked);
  };

  const upload = async () => {
    if (!supabase || !userId) { setError("Please log in before uploading."); return; }
    if (!file) { setError("Choose or record a video first."); return; }
    if (!caption.trim()) { setError("Add a caption before posting."); return; }
    setUploading(true); setError(""); setMessage("");
    const ext = file.name.split(".").pop()?.toLowerCase() || (file.type === "video/quicktime" ? "mov" : "mp4");
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;
    try {
      const { error: storageError } = await supabase.storage.from("skillup-videos").upload(path, file, {
        contentType: file.type || "video/mp4", cacheControl: "3600", upsert: false
      });
      if (storageError) throw storageError;
      const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle();
      const title = caption.trim().slice(0, 140);
      const { error: rowError } = await supabase.from("videos").insert({
        user_id: userId, creator_name: profile?.full_name || "SKILLUP member",
        title, description: caption.trim(), category: "Other", storage_path: path,
        mime_type: file.type || "video/mp4", file_size_bytes: file.size,
        status: "published"
      });
      if (rowError) {
        await supabase.storage.from("skillup-videos").remove([path]);
        throw rowError;
      }
      setMessage("Video posted!");
      setFile(null); setCaption("");
      onPosted();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed. Please try again.");
    } finally { setUploading(false); }
  };

  return <section className="upload-screen">
    <button className="back-button" onClick={onBack}><ArrowLeft size={18}/> Back to feed</button>
    <div className="upload-heading"><span className="eyebrow">SHARE WHAT YOU KNOW</span><h1 className="page-title">Post a <em>skill video.</em></h1><p>Choose a video from your gallery or record one with your camera.</p></div>
    {!file ? <div className="video-pick-panel">
      <div className="upload-cloud"><UploadCloud size={38}/></div>
      <h2>Select your video</h2><p>MP4, WebM or MOV · Maximum 50 MB</p>
      <div className="pick-actions">
        <button className="button gold-button" onClick={() => galleryRef.current?.click()}><Film size={18}/> Choose from gallery</button>
        <button className="button outline-button" onClick={() => cameraRef.current?.click()}><Camera size={18}/> Record video</button>
      </div>
      <input ref={galleryRef} hidden type="file" accept="video/*" onChange={e => choose(e.target.files?.[0])}/>
      <input ref={cameraRef} hidden type="file" accept="video/*" capture="environment" onChange={e => choose(e.target.files?.[0])}/>
    </div> : <div className="upload-preview">
      <div className="preview-video-wrap"><video src={previewUrl} controls playsInline preload="metadata"/></div>
      <div className="preview-file"><Film size={17}/><span>{file.name}</span><button onClick={() => setFile(null)} aria-label="Remove video"><X size={18}/></button></div>
      <label className="caption-label">Caption<input value={caption} onChange={e => setCaption(e.target.value)} maxLength={140} placeholder="What skill are you sharing?"/></label>
      <small className="caption-count">{caption.length}/140</small>
      <button className="button gold-button post-video-button" onClick={() => void upload()} disabled={uploading}>{uploading ? "Uploading..." : <><Plus size={18}/> Upload video</>}</button>
    </div>}
    {error && <p className="upload-error" role="alert">{error}</p>}
    {message && <p className="upload-success" role="status"><CheckCircle2 size={18}/>{message}</p>}
  </section>;
}
