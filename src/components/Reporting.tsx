import { useState } from "react";
import { supabase } from "../lib/supabase";

type Message = { role: "user" | "assistant"; content: string };
type Props = { userId: string; onBack: () => void };

export default function Reporting({ userId, onBack }: Props) {
  const [reportedRole, setReportedRole] = useState("teacher");
  const [personName, setPersonName] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", content: "Hi, I'm SKILLUP's support assistant. I'm here to listen and help you explain what happened. You can speak freely, and I'll ask one question at a time. What happened?" }
  ]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState("");
  const [category, setCategory] = useState("other");
  const [severity, setSeverity] = useState("normal");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const send = async (action: "chat" | "prepare_report" = "chat") => {
    if (!supabase || busy) return;
    const text = draft.trim();
    if (action === "chat" && !text) return;
    if (action === "prepare_report" && messages.length < 3) {
      setError("Please explain a little more before preparing your report.");
      return;
    }
    const next = action === "chat" ? [...messages, { role: "user" as const, content: text }] : messages;
    setMessages(next);
    setDraft("");
    setBusy(true);
    setError("");
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("safety-report-assistant", {
        body: { messages: next, action, reportedRole }
      });
      if (invokeError) throw invokeError;
      if (!data?.reply) throw new Error("The assistant did not return a reply.");
      setMessages(old => [...old, { role: "assistant", content: data.reply }]);
      if (action === "prepare_report" && data.summary) {
        setSummary(data.summary);
        setCategory(data.category || "other");
        setSeverity(data.severity || "normal");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to contact Gemini. Please try again.");
      if (action === "chat") setMessages(old => old.slice(0, -1));
    } finally {
      setBusy(false);
    }
  };

  const submitReport = async () => {
    if (!supabase || !summary || !personName.trim() || busy) return;
    setBusy(true); setError("");
    try {
      const { error: insertError } = await supabase.from("safety_reports").insert({
        reporter_id: userId,
        reported_role: reportedRole,
        reported_person_name: personName.trim(),
        category,
        summary,
        conversation: messages,
        ai_severity: severity
      });
      if (insertError) throw insertError;
      setSubmitted(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Your report could not be submitted.");
    } finally { setBusy(false); }
  };

  if (submitted) return <section className="safety-report-page">
    <button className="back-button" onClick={onBack}>← Back</button>
    <div className="safety-report-success"><h2>Report submitted</h2><p>Thank you for explaining what happened. Your report has been sent privately to the SKILLUP Admin team for review. Gemini does not decide the outcome.</p><button className="primary-button" onClick={onBack}>Done</button></div>
  </section>;

  return <section className="safety-report-page">
    <button className="back-button" onClick={onBack}>← Back</button>
    <div className="safety-report-heading"><span className="eyebrow">SKILLUP SAFETY</span><h1>Talk to our AI support assistant</h1><p>Gemini will listen, ask questions and help prepare a clear report. Admin makes all final decisions.</p></div>
    <div className="safety-report-details">
      <label>Who are you reporting?
        <select value={reportedRole} onChange={e=>setReportedRole(e.target.value)}>
          <option value="teacher">A teacher</option><option value="student">A student</option><option value="other">Someone else</option>
        </select>
      </label>
      <label>Their name on SKILLUP<input value={personName} onChange={e=>setPersonName(e.target.value)} placeholder="Enter their name" maxLength={100}/></label>
    </div>
    <div className="safety-chat-window" aria-live="polite">
      {messages.map((m,i)=><div key={i} className={m.role==="assistant"?"safety-chat-row assistant":"safety-chat-row user"}><div className="safety-chat-bubble">{m.content}</div></div>)}
      {busy&&<div className="safety-chat-typing">Gemini is thinking…</div>}
    </div>
    {error&&<p className="safety-report-error" role="alert">{error}</p>}
    {!summary ? <div className="safety-chat-compose"><textarea value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Write your message..." rows={2} maxLength={3000} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();void send("chat");}}}/><button disabled={busy||!draft.trim()} onClick={()=>void send("chat")}>Send</button><button className="secondary-button" disabled={busy||messages.length<3} onClick={()=>void send("prepare_report")}>Prepare report</button></div> : <div className="safety-report-review"><h3>Review your report</h3><p>{summary}</p><small>Category: {category.replaceAll("_"," ")} · Suggested priority: {severity}</small><p className="safety-report-note">This is an AI-generated summary of your account. Please check that it is accurate before sending. It is an allegation for admin review, not a finding of guilt.</p><div className="safety-report-actions"><button className="secondary-button" onClick={()=>{setSummary("");setMessages(old=>[...old,{role:"assistant",content:"Would you like to clarify anything before we prepare the report again?"}]);}}>Continue chatting</button><button className="primary-button" disabled={busy||!personName.trim()} onClick={()=>void submitReport()}>{busy?"Submitting…":"Submit to Admin"}</button></div></div>}
    <p className="safety-report-privacy">Your report is private. You can submit it even if you do not have screenshots. Do not include passwords or payment details.</p>
  </section>;
}