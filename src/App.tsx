import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "./lib/supabase";
import VideoUpload from "./components/VideoUpload";
import Messages from "./components/Messages";
import {
  Award, BookOpen, Bookmark, ChevronRight, Compass, GraduationCap,
  Heart, House, Menu, MessageCircle, Plus, Search, Settings,
  UserRound, Video, Wallet, X
} from "lucide-react";

type Tab = "Home" | "Explore" | "Create" | "Learn" | "Profile" | "Upload" | "Messages";
const courses = [
  { title: "Design a professional logo", teacher: "Aminata Creative", category: "Design", price: "$10", duration: "42 min" },
  { title: "Start a small business online", teacher: "Samuel Conteh", category: "Business", price: "$15", duration: "1h 10m" },
  { title: "Speak English with confidence", teacher: "Mariama J.", category: "Languages", price: "$8", duration: "55 min" }
];

export default function App() {
  const [started, setStarted] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup" | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [signedInEmail, setSignedInEmail] = useState("");
  const [active, setActive] = useState<Tab>("Home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [liked, setLiked] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [following, setFollowing] = useState<string[]>([]);
  const [userId, setUserId] = useState("");
  const [videos, setVideos] = useState<any[]>([]);
  const [soundOn, setSoundOn] = useState(false);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedRefresh, setFeedRefresh] = useState(0);
  const [commentRows, setCommentRows] = useState<Record<string, any[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [openComments, setOpenComments] = useState<string[]>([]);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        setSignedInEmail(data.session.user.email ?? "");
        setUserId(data.session.user.id);
        setStarted(true);
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedInEmail(session?.user.email ?? "");
      setUserId(session?.user.id ?? "");
      setStarted(Boolean(session?.user));
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthError("");
    if (!supabase) {
      setAuthError("Authentication is not configured yet. Add the Supabase URL and anon key in Vercel environment variables.");
      return;
    }
    setAuthBusy(true);
    try {
      if (authMode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email, password, options: { data: { display_name: displayName } }
        });
        if (error) throw error;
        if (data.session) {
          setSignedInEmail(data.user?.email ?? email);
          setStarted(true);
        } else {
          setAuthError("Check your email to confirm your account, then log in.");
          setAuthMode("login");
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setSignedInEmail(data.user.email ?? email);
        setUserId(data.user.id);
        setStarted(true);
      }
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Authentication failed. Please try again.");
    } finally {
      setAuthBusy(false);
    }
  };

  const nav = [
    { label: "Home" as Tab, icon: House },
    { label: "Explore" as Tab, icon: Compass },
    { label: "Create" as Tab, icon: Plus },
    { label: "Learn" as Tab, icon: BookOpen },
    { label: "Profile" as Tab, icon: UserRound },
    { label: "Messages" as Tab, icon: MessageCircle }
  ];
  const showNotice = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(""), 3500); };


  useEffect(() => {
    if (!supabase || !started || !userId) return;
    let active = true;
    (async () => {
      setFeedLoading(true);
      const {data,error} = await supabase.from("videos").select("id,user_id,creator_name,title,description,storage_path,created_at").eq("status","published").order("created_at",{ascending:false});
      if (error) { if(active) showNotice(error.message); setFeedLoading(false); return; }
      const rows = data || [];
      const ids = rows.map((v:any)=>v.id);
      const owners = [...new Set(rows.map((v:any)=>v.user_id))];
      const [allLikes,myLikes,mySaves,myFollows,allComments] = await Promise.all([
        ids.length ? supabase.from("video_likes").select("video_id").in("video_id",ids) : Promise.resolve({data:[],error:null}),
        supabase.from("video_likes").select("video_id").eq("user_id",userId),
        supabase.from("video_saves").select("video_id").eq("user_id",userId),
        owners.length ? supabase.from("user_follows").select("followed_id").eq("follower_id",userId).in("followed_id",owners) : Promise.resolve({data:[],error:null}),
        ids.length ? supabase.from("video_comments").select("video_id").in("video_id",ids) : Promise.resolve({data:[],error:null})
      ]);
      if (!active) return;
      const count=(list:any[])=>list.reduce((o:any,r:any)=>{o[r.video_id]=(o[r.video_id]||0)+1;return o;},{});
      const lc=count(allLikes.data||[]), cc=count(allComments.data||[]);
      setLiked((myLikes.data||[]).map((r:any)=>r.video_id));
      setSaved((mySaves.data||[]).map((r:any)=>r.video_id));
      setFollowing((myFollows.data||[]).map((r:any)=>r.followed_id));
      setVideos(rows.map((v:any)=>({...v,video_url:supabase!.storage.from("skillup-videos").getPublicUrl(v.storage_path).data.publicUrl,like_count:lc[v.id]||0,comment_count:cc[v.id]||0})));
      setFeedLoading(false);
    })();
    return ()=>{active=false;};
  },[started,userId,feedRefresh]);

  useEffect(() => {
    const nodes=Array.from(document.querySelectorAll<HTMLVideoElement>(".skillup-video-player"));
    const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
      const el=entry.target as HTMLVideoElement;
      if(entry.isIntersecting && entry.intersectionRatio>0.6){el.muted=!soundOn;void el.play().catch(()=>{});} else el.pause();
    }),{threshold:[0,0.6,1]});
    nodes.forEach(el=>observer.observe(el));
    return ()=>observer.disconnect();
  },[videos,soundOn,active]);

  const toggleLike=async(id:string)=>{
    if(!supabase||!userId)return;
    const exists=liked.includes(id);
    const result=exists?await supabase.from("video_likes").delete().eq("video_id",id).eq("user_id",userId):await supabase.from("video_likes").insert({video_id:id,user_id:userId});
    if(result.error)return showNotice(result.error.message);
    setLiked(old=>exists?old.filter(x=>x!==id):[...old,id]);
    setVideos(old=>old.map(v=>v.id===id?{...v,like_count:Math.max(0,v.like_count+(exists?-1:1))}:v));
  };
  const toggleSave=async(id:string)=>{
    if(!supabase||!userId)return;
    const exists=saved.includes(id);
    const result=exists?await supabase.from("video_saves").delete().eq("video_id",id).eq("user_id",userId):await supabase.from("video_saves").insert({video_id:id,user_id:userId});
    if(result.error)return showNotice(result.error.message);
    setSaved(old=>exists?old.filter(x=>x!==id):[...old,id]);
  };
  const toggleFollow=async(id:string)=>{
    if(!supabase||!userId||id===userId)return;
    const exists=following.includes(id);
    const result=exists?await supabase.from("user_follows").delete().eq("follower_id",userId).eq("followed_id",id):await supabase.from("user_follows").insert({follower_id:userId,followed_id:id});
    if(result.error)return showNotice(result.error.message);
    setFollowing(old=>exists?old.filter(x=>x!==id):[...old,id]);
  };
  const loadComments=async(id:string)=>{
    if(!supabase)return;
    const {data,error}=await supabase.from("video_comments").select("id,display_name,body,created_at").eq("video_id",id).order("created_at");
    if(error)return showNotice(error.message);
    setCommentRows(old=>({...old,[id]:data||[]}));
  };
  const postComment=async(id:string)=>{
    if(!supabase||!userId)return showNotice("Log in to comment.");
    const body=(commentDrafts[id]||"").trim();if(!body)return;
    const {data:profile}=await supabase.from("profiles").select("full_name").eq("id",userId).maybeSingle();
    const {error}=await supabase.from("video_comments").insert({video_id:id,user_id:userId,display_name:profile?.full_name||signedInEmail.split("@")[0]||"Member",body});
    if(error)return showNotice(error.message);
    setCommentDrafts(old=>({...old,[id]:""}));await loadComments(id);
  };

  if (authMode) return (
    <main className="welcome-screen">
      <div className="welcome-brand">
        <div className="welcome-book">📖<span>★</span></div>
        <h1>SKILL<span>UP</span></h1>
        <h2>{authMode === "login" ? "WELCOME BACK" : "CREATE YOUR ACCOUNT"}</h2>
        <p>{authMode === "login" ? "Log in to continue learning and sharing." : "Join the SKILLUP learning community."}</p>
      </div>
      <form className="auth-form" onSubmit={submitAuth}>
        {authMode === "signup" && <label>Full name<input autoComplete="name" value={displayName} onChange={e => setDisplayName(e.target.value)} required placeholder="Your name"/></label>}
        <label>Email address<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="you@example.com"/></label>
        <label>Password<input type="password" autoComplete={authMode === "login" ? "current-password" : "new-password"} minLength={6} value={password} onChange={e => setPassword(e.target.value)} required placeholder="At least 6 characters"/></label>
        {authError && <p className="auth-error" role="alert">{authError}</p>}
        <button type="submit" disabled={authBusy}>{authBusy ? "Please wait..." : authMode === "login" ? "Log In" : "Create Account"}</button>
      </form>
      <div className="welcome-actions">
        <button type="button" onClick={() => {setAuthError("");setAuthMode(authMode === "login" ? "signup" : "login");}}>{authMode === "login" ? "Create an account" : "Already have an account? Log in"}</button>
        <button type="button" onClick={() => {setAuthMode(null);setAuthError("");}}>Back</button>
      </div>
    </main>
  );

  if (!started) return (
    <main className="welcome-screen">
      <div className="welcome-brand">
        <div className="welcome-book">📖<span>★</span></div>
        <h1>SKILL<span>UP</span></h1>
        <h2>LEARN. SHARE. GROW.</h2>
        <p>A social learning platform for a smarter Africa and a better world.</p>
      </div>
      <div className="graduate-art"><div className="africa-glow">AFRICA</div><div className="graduate-emoji">🎓</div></div>
      <div className="welcome-actions">
        <button onClick={() => setAuthMode("signup")}>Get Started</button>
        <button onClick={() => setAuthMode("login")}>Log In</button>
      </div>
    </main>
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setActive("Home")} aria-label="SKILLUP home">
          <span className="brand-mark">S</span><span>SKILL<span className="gold">UP</span><small>LEARN. SHARE. GROW.</small></span>
        </button>
        <nav className="desktop-nav" aria-label="Main navigation">
          {nav.map(({ label, icon: Icon }) => <button key={label} className={active === label ? "nav-link active" : "nav-link"} onClick={() => setActive(label)}><Icon size={17}/>{label}</button>)}
        </nav>
        <div className="top-actions">
          <button className="icon-button" aria-label="Search" onClick={() => setActive("Explore")}><Search size={20}/></button>
          <button className="avatar" onClick={() => setActive("Profile")}>{signedInEmail ? signedInEmail.slice(0,1).toUpperCase() : "M"}</button>
          <button className="icon-button mobile-toggle" aria-label="Open menu" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X/> : <Menu/>}</button>
        </div>
      </header>
      {menuOpen && <div className="mobile-menu">{nav.map(({label,icon:Icon}) => <button key={label} onClick={() => {setActive(label);setMenuOpen(false);}}><Icon size={18}/>{label}</button>)}</div>}

      <main className="main-content">

        {active === "Upload" && <VideoUpload userId={userId} onBack={() => setActive("Profile")} onPosted={() => { setActive("Profile"); setFeedLoading(true); setFeedRefresh(v => v + 1); }}/ >}\n        {active === "Messages" && <Messages userId={userId} />}\n\n        {active === "Home" && <section className="feed-page">
          <div className="feed-tabs"><button className="feed-tab-active">For You</button><button onClick={()=>setActive("Profile")}>Following</button><button aria-label="Search" onClick={()=>setActive("Explore")}><Search size={20}/></button></div>
          {feedLoading && <p className="empty-state">Loading videos...</p>}
          {!feedLoading && videos.length===0 && <p className="empty-state">No videos yet</p>}
          {videos.map(video=><article className="feed-video" key={video.id}>
            <div className="feed-video-art">
              <video className="skillup-video-player" src={video.video_url} controls playsInline muted={!soundOn} preload="metadata"/>
              <button className="sound-toggle" onClick={()=>{const enable=!soundOn;document.querySelectorAll<HTMLVideoElement>(".skillup-video-player").forEach(player=>{player.muted=!enable;if(enable)void player.play().catch(()=>{});});setSoundOn(enable);}}>{soundOn?"Sound on":"Tap for sound"}</button>
              <div className="feed-overlay"><b>{video.title}</b>{video.description&&<p>{video.description}</p>}<strong>@{video.creator_name||"Creator"}</strong></div>
            </div>
            <div className="feed-actions">
              <button onClick={()=>void toggleLike(video.id)} aria-label="Like"><Heart fill={liked.includes(video.id)?"currentColor":"none"} color={liked.includes(video.id)?"#e53955":"currentColor"}/><small>{video.like_count}</small></button>
              <button onClick={()=>{const open=openComments.includes(video.id);setOpenComments(old=>open?old.filter(x=>x!==video.id):[...old,video.id]);if(!open)void loadComments(video.id);}}><MessageCircle/><small>{video.comment_count} Comments</small></button>
              <button onClick={()=>void toggleSave(video.id)}><Bookmark fill={saved.includes(video.id)?"currentColor":"none"}/><small>{saved.includes(video.id)?"Saved":"Save"}</small></button>
            </div>
            <div className="feed-follow"><b>{video.creator_name||"Creator"}</b>{video.user_id!==userId&&<button onClick={()=>void toggleFollow(video.user_id)}>{following.includes(video.user_id)?"✓ Following":"＋ Follow"}</button>}</div>
            {openComments.includes(video.id)&&<div className="comments-panel">
              {(commentRows[video.id]||[]).map((comment:any)=><div className="comment-row" key={comment.id}><b>{comment.display_name}</b><span>{comment.body}</span><small>{new Date(comment.created_at).toLocaleString()}</small></div>)}
              {(commentRows[video.id]||[]).length===0&&<small>No comments yet.</small>}
              <div className="comment-compose"><input value={commentDrafts[video.id]||""} onChange={e=>setCommentDrafts(old=>({...old,[video.id]:e.target.value}))} placeholder="Write a comment..." maxLength={500}/><button onClick={()=>void postComment(video.id)}>Post</button></div>
            </div>}
          </article>)}
        </section>}
        
        {active === "Explore" && <section className="page-section">
          <span className="eyebrow">FIND YOUR NEXT SKILL</span><h1 className="page-title">Explore <em>what's possible.</em></h1>
          <div className="search-box"><Search size={18}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search skills, courses or teachers..."/></div>
          <div className="chips"><span>All skills</span><span>Business</span><span>Technology</span><span>Design</span><span>Languages</span><span>Marketing</span></div>
          <h2>Popular courses</h2><div className="course-grid">{courses.filter(c => (c.title + c.category + c.teacher).toLowerCase().includes(query.toLowerCase())).map(course => <article className="course-card" key={course.title}><div className="course-art lavender"><span>{course.category}</span><BookOpen size={42}/><small>{course.duration}</small></div><div className="course-info"><h3>{course.title}</h3><p>By {course.teacher}</p><div className="course-bottom"><strong>{course.price}</strong><button className="small-button" onClick={() => showNotice("Course details and checkout will be connected to the course backend.")}>View course</button></div></div></article>)}</div>
        </section>}

        {active === "Create" && <section className="page-section create-panel"><span className="eyebrow">SHARE WHAT YOU KNOW</span><h1 className="page-title">Create. Teach. <em>Inspire.</em></h1><p className="lead">Everyone has something worth sharing. Start with a short educational video or apply to become a course teacher.</p><div className="create-grid"><article><div className="create-icon"><Video/></div><h2>Share a skill video</h2><p>Post a helpful short video. Free educational videos stay free to watch.</p><button className="button outline-button" onClick={() => setActive("Upload")}><Plus size={17}/> Upload video</button></article><article><div className="create-icon"><GraduationCap/></div><h2>Apply to teach</h2><p>Build a teacher profile and submit your course ideas for review.</p><button className="button gold-button" onClick={() => showNotice("Teacher applications will be connected to the review system.")}>Apply as teacher <ChevronRight size={17}/></button></article></div></section>}

        {active === "Learn" && <section className="page-section"><span className="eyebrow">YOUR LEARNING JOURNEY</span><h1 className="page-title">Keep moving <em>forward.</em></h1><div className="learning-summary"><div><BookOpen/><strong>0</strong><span>Courses enrolled</span></div><div><Wallet/><strong>$0</strong><span>Teacher earnings</span></div><div><Award/><strong>0</strong><span>Certificates</span></div></div><h2>Discover a course</h2><div className="course-grid">{courses.map(course => <article className="course-card" key={course.title}><div className="course-art mint"><span>{course.category}</span><BookOpen size={42}/><small>{course.duration}</small></div><div className="course-info"><h3>{course.title}</h3><p>By {course.teacher}</p><div className="course-bottom"><strong>{course.price}</strong><button className="small-button" onClick={() => showNotice("Enrollment and secure payment are not connected yet.")}>Details</button></div></div></article>)}</div></section>}

        {active === "Profile" && <section className="page-section profile-section"><div className="profile-card"><div className="profile-avatar">M</div><div><span className="eyebrow">YOUR SKILLUP PROFILE</span><h1>Welcome to SKILLUP</h1><p>{signedInEmail || "Your profile, teaching journey and learning progress."}</p></div></div><div className="profile-stats"><div><b>0</b><span>Videos</span></div><div><b>{following.length}</b><span>Following</span></div><div><b>{liked.length}</b><span>Likes</span></div></div><div className="profile-video-tools"><div className="profile-video-heading"><h2>My Videos</h2><button className="button gold-button" onClick={() => setActive("Upload")}><Plus size={17}/> Upload video</button></div>{videos.filter(video => video.user_id === userId).length === 0 ? <p className="profile-empty-videos">You have not posted any videos yet. Upload your first skill video here.</p> : <div className="profile-video-grid">{videos.filter(video => video.user_id === userId).map(video => <article className="profile-video-card" key={video.id}><div className="profile-video-media"><video className="skillup-video-player" src={video.video_url} controls playsInline muted={!soundOn} preload="metadata"/><button className="profile-sound-toggle" aria-label={soundOn ? "Mute video" : "Turn video sound on"} onClick={()=>{const enable=!soundOn;document.querySelectorAll<HTMLVideoElement>(".skillup-video-player").forEach(player=>{player.muted=!enable;if(enable)void player.play().catch(()=>{});});setSoundOn(enable);}}>{soundOn?"Sound on":"Tap for sound"}</button></div><div><b>{video.title}</b><small>{new Date(video.created_at).toLocaleDateString()}</small></div></article>)}</div>}</div><div className="profile-links"><div><UserRound/> Account settings <ChevronRight/></div><div><Wallet/> Teacher earnings <ChevronRight/></div><div><Bookmark/> Saved videos ({saved.length}) <ChevronRight/></div><div><Settings/> Preferences <ChevronRight/></div></div><p className="notice">This preview is not connected to a real user account yet.</p></section>}
      </main>
      {notice && <div className="toast-message" role="status">{notice}</div>}
      <footer><div className="footer-brand"><span className="brand-mark">S</span><b>SKILL<span className="gold">UP</span></b></div><span>Learn. Share. Grow.</span><span>© 2026 SKILLUP</span></footer>
      <nav className="bottom-nav" aria-label="Mobile navigation">{nav.map(({label,icon:Icon}) => <button key={label} onClick={() => setActive(label)} className={active===label ? "bottom-item active" : "bottom-item"}><Icon size={20}/><small>{label}</small></button>)}</nav>
    </div>
  );
}
