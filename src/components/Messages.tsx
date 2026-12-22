import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Mic, Send, Square, X, UserPlus, Search, MessageCircle } from "lucide-react";
import { supabase } from "../lib/supabase";

type Props = { userId: string };
type Chat = { id: string; name: string; last: string; time: string };
type Message = { id: string; sender_id: string; receiver_id: string; text: string | null; audio_url: string | null; created_at: string; audioPlayback?: string };

export default function Messages({ userId }: Props) {
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChat, setActiveChat] = useState<Chat | null>(null);
  const [rows, setRows] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const [showNewChat, setShowNewChat] = useState(false);
  const [memberQuery, setMemberQuery] = useState("");
  const [members, setMembers] = useState<{id:string;full_name:string|null;avatar_url:string|null}[]>([]);
  const [memberLoading, setMemberLoading] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const discardRecordingRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const loadChats = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    const { data, error: queryError } = await supabase.from("messages").select("sender_id,receiver_id,text,audio_url,created_at").order("created_at", { ascending: false });
    if (queryError) { setError(queryError.message); setLoading(false); return; }
    const latest = new Map<string, any>();
    (data || []).forEach(m => { const other = m.sender_id === userId ? m.receiver_id : m.sender_id; if (!latest.has(other)) latest.set(other, m); });
    const ids = [...latest.keys()];
    const { data: profiles } = ids.length ? await supabase.from("profiles").select("id,full_name").in("id", ids) : { data: [] as any[] };
    const names = new Map((profiles || []).map(p => [p.id, p.full_name || "SKILLUP member"]));
    setChats(ids.map(id => { const m = latest.get(id); return { id, name: names.get(id) || "SKILLUP member", last: m.text || (m.audio_url ? "🎤 Voice message" : "Message"), time: m.created_at }; }));
    setLoading(false);
  }, [userId]);

  const openNewChat = async () => {
    setShowNewChat(true); setMemberQuery(""); setError("");
    if (members.length || !supabase) return;
    setMemberLoading(true);
    const { data, error: memberError } = await supabase.from("profiles").select("id,full_name,avatar_url").neq("id", userId).order("full_name", { ascending: true }).limit(100);
    if (memberError) setError("Could not load members. " + memberError.message);
    else setMembers(data || []);
    setMemberLoading(false);
  };

  const loadMessages = useCallback(async (chat: Chat) => {
    if (!supabase) return;
    setError("");
    const { data, error: queryError } = await supabase.from("messages").select("id,sender_id,receiver_id,text,audio_url,created_at").or(`and(sender_id.eq.${userId},receiver_id.eq.${chat.id}),and(sender_id.eq.${chat.id},receiver_id.eq.${userId})`).order("created_at", { ascending: true });
    if (queryError) { setError(queryError.message); return; }
    const withAudio = await Promise.all((data || []).map(async m => {
      if (!m.audio_url) return m;
      const { data: signed } = await supabase!.storage.from("voice-messages").createSignedUrl(m.audio_url, 3600);
      return { ...m, audioPlayback: signed?.signedUrl };
    }));
    setRows(withAudio);
    setTimeout(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }), 50);
  }, [userId]);

  useEffect(() => { void loadChats(); }, [loadChats]);
  useEffect(() => { if (activeChat) void loadMessages(activeChat); }, [activeChat, loadMessages]);
  useEffect(() => { if (!recording) return; timerRef.current = window.setInterval(() => setSeconds(s => s + 1), 1000); return () => { if (timerRef.current) window.clearInterval(timerRef.current); }; }, [recording]);
  useEffect(() => () => { streamRef.current?.getTracks().forEach(t => t.stop()); if (timerRef.current) window.clearInterval(timerRef.current); }, []);

  const sendText = async () => {
    const text = draft.trim();
    if (!supabase || !activeChat || !text || sending) return;
    setSending(true); setError("");
    const { error: sendError } = await supabase.from("messages").insert({ sender_id: userId, receiver_id: activeChat.id, text, audio_url: null });
    if (sendError) setError(sendError.message); else { setDraft(""); await loadMessages(activeChat); await loadChats(); }
    setSending(false);
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { setError("Voice recording is not supported by this browser. Use HTTPS and a recent browser."); return; }
    try {
      setError(""); setRecordedBlob(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, sampleRate: 24000, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      streamRef.current = stream;
      const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find(t => MediaRecorder.isTypeSupported(t));
      // Lower bitrate keeps voice clear while reducing mobile-data use in slower networks.
      const recorderOptions: MediaRecorderOptions = { audioBitsPerSecond: 24000 };
      if (mime) recorderOptions.mimeType = mime;
      const recorder = new MediaRecorder(stream, recorderOptions);
      recorderRef.current = recorder; chunksRef.current = [];
      recorder.ondataavailable = e => { if (e.data.size) chunksRef.current.push(e.data); };
      recorder.onstop = () => { const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" }); if (discardRecordingRef.current) { setRecordedBlob(null); discardRecordingRef.current = false; } else { setRecordedBlob(blob); } stream.getTracks().forEach(t => t.stop()); streamRef.current = null; };
      recorder.start(); setSeconds(0); setRecording(true);
    } catch (e) { setError(e instanceof Error ? e.message : "Microphone permission was denied."); }
  };

  const stopRecording = (discard = false) => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
    setRecording(false);
    if (discard) { setRecordedBlob(null); chunksRef.current = []; }
  };

  const sendVoice = async () => {
    if (!supabase || !activeChat || !recordedBlob || sending) return;
    setSending(true); setError("");
    const ext = recordedBlob.type.includes("mp4") ? "m4a" : recordedBlob.type.includes("ogg") ? "ogg" : "webm";
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;
    try {
      const { error: uploadError } = await supabase.storage.from("voice-messages").upload(path, recordedBlob, {
        contentType: recordedBlob.type || "audio/webm",
        cacheControl: "3600",
        upsert: false
      });
      if (uploadError) throw uploadError;
      // Insert the message record BEFORE signing the private object. The storage read policy
      // checks that the current user is a participant in this message.
      const { data: inserted, error: insertError } = await supabase.from("messages").insert({
        sender_id: userId, receiver_id: activeChat.id, text: null, audio_url: path
      }).select("id,sender_id,receiver_id,text,audio_url,created_at").single();
      if (insertError) { await supabase.storage.from("voice-messages").remove([path]); throw insertError; }
      const { data: signed, error: signedError } = await supabase.storage.from("voice-messages").createSignedUrl(path, 3600);
      // The voice message is already safely sent. If signing is temporarily unavailable,
      // keep it in the chat and let the next chat refresh obtain its playback URL.
      if (inserted) setRows(current => [...current, { ...inserted, audioPlayback: signed?.signedUrl }]);
      if (signedError) setError("Voice message sent. Playback link will refresh when the chat reloads.");
      setRecordedBlob(null);
      setSeconds(0);
      requestAnimationFrame(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }));
      void loadChats();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not send voice message."); }
    finally { setSending(false); }
  };

  const formatTime = (value: number) => `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;

  if (!activeChat) return <section className="messages-screen">
    <div className="messages-heading">
      <span className="eyebrow">YOUR CONVERSATIONS</span>
      <div className="messages-title-row"><h1 className="page-title">Messages.</h1><button className="new-chat-button" onClick={() => void openNewChat()}><UserPlus size={18}/> New message</button></div>
      <p>Chat and share voice messages with people on SKILLUP.</p>
    </div>
    {loading ? <p className="empty-state">Loading conversations...</p> : chats.length === 0 ? <div className="messages-empty"><div>💬</div><h2>No conversations yet</h2><p>Start a private conversation with another SKILLUP member.</p><button className="new-chat-button empty-new-chat" onClick={() => void openNewChat()}><MessageCircle size={18}/> Find a member</button></div> : <div className="chat-list">{chats.map(chat => <button key={chat.id} className="chat-list-item" onClick={() => setActiveChat(chat)}><span className="chat-avatar">{chat.name.slice(0,1).toUpperCase()}</span><span className="chat-preview"><b>{chat.name}</b><small>{chat.last}</small></span><time>{new Date(chat.time).toLocaleDateString()}</time></button>)}</div>}
    {error && <p className="upload-error">{error}</p>}
    {showNewChat && <div className="new-chat-backdrop" onClick={() => setShowNewChat(false)}>
      <div className="new-chat-panel" role="dialog" aria-modal="true" aria-label="Start a new conversation" onClick={e => e.stopPropagation()}>
        <div className="new-chat-panel-heading"><div><span className="eyebrow">CONNECT ON SKILLUP</span><h2>New message</h2></div><button onClick={() => setShowNewChat(false)} aria-label="Close"><X/></button></div>
        <label className="member-search"><Search size={18}/><input autoFocus value={memberQuery} onChange={e => setMemberQuery(e.target.value)} placeholder="Search members by name..."/></label>
        <div className="member-results">
          {memberLoading ? <p className="member-empty">Finding SKILLUP members...</p> : members.filter(m => (m.full_name || "SKILLUP member").toLowerCase().includes(memberQuery.toLowerCase())).length ? members.filter(m => (m.full_name || "SKILLUP member").toLowerCase().includes(memberQuery.toLowerCase())).map(member => <button className="member-result" key={member.id} onClick={() => { const chat={id:member.id,name:member.full_name || "SKILLUP member",last:"Start a conversation",time:new Date().toISOString()}; setActiveChat(chat); setShowNewChat(false); }}>
            <span className="chat-avatar">{member.avatar_url ? <img src={member.avatar_url} alt=""/> : (member.full_name || "S").slice(0,1).toUpperCase()}</span><span><b>{member.full_name || "SKILLUP member"}</b><small>Start a private conversation</small></span><MessageCircle size={18}/>
          </button>) : <p className="member-empty">{memberQuery ? "No members match that name." : "No other members found yet."}</p>}
        </div>
      </div>
    </div>}
  </section>;

  return <section className="messages-screen chat-screen">
    <header className="chat-header"><button onClick={() => { setActiveChat(null); setRecordedBlob(null); }}><ArrowLeft/></button><span className="chat-avatar">{activeChat.name.slice(0,1).toUpperCase()}</span><b>{activeChat.name}</b></header>
    <div className="chat-messages" ref={scrollRef}>
      {rows.map(m => <div key={m.id} className={m.sender_id === userId ? "message-bubble mine" : "message-bubble theirs"}>
        {m.text && <p>{m.text}</p>}
        {m.audio_url && (m.audioPlayback ? <audio controls preload="none" src={m.audioPlayback}/> : <small>Voice message unavailable</small>)}
        <time>{new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
      </div>)}
      {!rows.length && <p className="chat-start-note">This is the beginning of your conversation.</p>}
    </div>
    {recording && <div className="recording-panel"><span className="record-dot"/><b>Recording</b><time>{formatTime(seconds)}</time><div className="waveform">{Array.from({length:24}, (_,i) => <i key={i} style={{height:`${8 + (i * 17 % 22)}px`}}/>)}</div><button onClick={() => stopRecording(true)} aria-label="Cancel recording"><X/></button><button className="stop-record" onClick={() => stopRecording(false)} aria-label="Stop recording"><Square/></button></div>}
    {recordedBlob && !recording && <div className="voice-preview"><span>Voice message ready</span><audio controls src={URL.createObjectURL(recordedBlob)}/><button onClick={() => setRecordedBlob(null)}><X/></button><button disabled={sending} onClick={() => void sendVoice()}>{sending ? "Sending..." : "Send voice"}</button></div>}
    <div className="chat-compose"><button className={recording ? "mic-button recording" : "mic-button"} onPointerDown={e => { e.preventDefault(); if (!recording) void startRecording(); }} onPointerUp={e => { e.preventDefault(); if (recording) stopRecording(false); }} onPointerLeave={() => { if (recording) stopRecording(false); }} onContextMenu={e => e.preventDefault()} aria-label="Hold to record voice"><Mic size={20}/></button><input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === "Enter") void sendText(); }} placeholder="Write a message..." maxLength={5000}/><button className="send-message" disabled={!draft.trim() || sending} onClick={() => void sendText()} aria-label="Send message"><Send size={19}/></button></div>
    {error && <p className="upload-error chat-error">{error}</p>}
    <small className="hold-hint">Hold the microphone button to record a voice message.</small>
  </section>;
}
