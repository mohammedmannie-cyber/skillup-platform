import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, X } from "lucide-react";
import { supabase } from "../lib/supabase";

type NotificationRow = {
  id: string; type: string; title: string; body: string;
  target_type: string | null; target_id: string | null;
  read_at: string | null; created_at: string;
};

export default function Notifications({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [busy, setBusy] = useState(false);
  const unread = rows.filter(row => !row.read_at).length;

  const load = useCallback(async () => {
    if (!supabase || !userId) return;
    // Deliver queued important email alerts for this signed-in account.
    void supabase.functions.invoke("send-notification-emails", { body: {} });
    const { data, error } = await supabase.from("notifications")
      .select("id,type,title,body,target_type,target_id,read_at,created_at")
      .eq("user_id", userId).order("created_at", { ascending: false }).limit(40);
    if (!error) setRows((data || []) as NotificationRow[]);
  }, [userId]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 25000);
    return () => window.clearInterval(timer);
  }, [load]);

  const markRead = async (id: string) => {
    if (!supabase) return;
    const now = new Date().toISOString();
    const { error } = await supabase.from("notifications").update({ read_at: now }).eq("id", id).eq("user_id", userId);
    if (!error) setRows(current => current.map(row => row.id === id ? { ...row, read_at: now } : row));
  };

  const markAllRead = async () => {
    if (!supabase || !unread || busy) return;
    setBusy(true);
    const now = new Date().toISOString();
    const { error } = await supabase.from("notifications").update({ read_at: now }).eq("user_id", userId).is("read_at", null);
    if (!error) setRows(current => current.map(row => ({ ...row, read_at: row.read_at || now })));
    setBusy(false);
  };

  if (!userId) return null;
  return <div className="notification-wrap">
    <button className="icon-button notification-bell" aria-label="Notifications" aria-expanded={open} onClick={() => { setOpen(value => !value); if (!open) void load(); }}>
      <Bell size={20}/>{unread > 0 && <span className="notification-count">{unread > 99 ? "99+" : unread}</span>}
    </button>
    {open && <section className="notification-panel" aria-label="Notifications">
      <header className="notification-heading"><div><b>Notifications</b><small>{unread ? unread + " unread" : "You're all caught up"}</small></div><div className="notification-heading-actions">
        {unread > 0 && <button onClick={() => void markAllRead()} disabled={busy} aria-label="Mark all as read"><CheckCheck size={17}/></button>}
        <button onClick={() => setOpen(false)} aria-label="Close notifications"><X size={17}/></button>
      </div></header>
      <div className="notification-list">
        {rows.length === 0 ? <p className="notification-empty">No notifications yet. Updates about your learning, messages and activities will appear here.</p> :
          rows.map(row => <button className={"notification-item" + (!row.read_at ? " unread" : "")} key={row.id} onClick={() => { if (!row.read_at) void markRead(row.id); }}>
            <span className="notification-dot">{!row.read_at ? "•" : " "}</span><span className="notification-copy"><b>{row.title}</b><span>{row.body}</span><small>{new Date(row.created_at).toLocaleString()}</small></span>
          </button>)}
      </div>
    </section>}
  </div>;
}
