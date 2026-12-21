import { useEffect, useState, type FormEvent } from "react";
import { supabase, isSupabaseConfigured } from "./lib/supabase";
import {
  Award, BookOpen, Bookmark, Check, ChevronRight, Compass, GraduationCap,
  Heart, House, Menu, MessageCircle, Play, Plus, Search, Settings, Share2,
  UserRound, Video, Wallet, X
} from "lucide-react";

type Tab = "Home" | "Explore" | "Create" | "Learn" | "Profile";
type VideoItem = { id: number; creator: string; skill: string; category: string; likes: number; tone: string };

const sampleVideos: VideoItem[] = [
  { id: 1, creator: "Aminata Creative", skill: "Three simple design principles every beginner should know", category: "DESIGN", likes: 1200, tone: "design" },
  { id: 2, creator: "Samuel Conteh", skill: "One business lesson I wish I knew earlier", category: "BUSINESS", likes: 856, tone: "business" },
  { id: 3, creator: "Mariama J.", skill: "Practise English confidently every day", category: "LANGUAGES", likes: 642, tone: "language" }
];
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
  const [liked, setLiked] = useState<number[]>([]);
  const [saved, setSaved] = useState<number[]>([]);
  const [following, setFollowing] = useState<string[]>([]);
  const [feedTab, setFeedTab] = useState("For You");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        setSignedInEmail(data.session.user.email ?? "");
        setStarted(true);
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedInEmail(session?.user.email ?? "");
      if (session?.user) setStarted(true);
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
    { label: "Profile" as Tab, icon: UserRound }
  ];
  const toggleNumber = (items: number[], id: number, setter: (v: number[]) => void) =>
    setter(items.includes(id) ? items.filter(x => x !== id) : [...items, id]);
  const showNotice = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(""), 3500); };

  if (!started && !authMode) return (
    <main className="welcome-screen">
      <div className="welcome-brand">
        <div className="welcome-book">📖<span>★</span></div>
        <h1>SKILL<span>UP</span></h1>
        <h2>LEARN. SHARE. GROW.</h2>
        <p>A social learning platform for a smarter Africa and a better world.</p>
      </div>
      <div className="graduate-art"><div className="africa-glow">AFRICA</div><div className="graduate-emoji">🎓</div></div>
      <div className="welcome-actions">
        <button onClick={() => setAuthMode("signup")}>Create Account</button>
        <button onClick={() => { setAuthError(""); setAuthMode("login"); }}>Log In</button>
      </div>
    </main>
  );

  if (!started && authMode) return (
    <main className="welcome-screen auth-screen">
      <div className="auth-card">
        <button type="button" className="auth-back" onClick={() => { setAuthMode(null); setAuthError(""); }}>← Back</button>
        <div className="welcome-book">📖<span>★</span></div>
        <h1>{authMode === "signup" ? "Create your account" : "Welcome back"}</h1>
        <p className="auth-intro">{authMode === "signup" ? "Join SKILLUP and start learning and sharing." : "Log in to continue your learning journey."}</p>
        <form className="auth-form" onSubmit={submitAuth}>
          {authMode === "signup" && (
            <label>
              Your name
              <input autoComplete="name" value={displayName} onChange={e => setDisplayName(e.target.value)} required maxLength={80} placeholder="Your full name" />
            </label>
          )}
          <label>
            Email address
            <input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value.trim())} required placeholder="you@example.com" />
          </label>
          <label>
            Password
            <input type="password" autoComplete={authMode === "signup" ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} required minLength={6} placeholder="At least 6 characters" />
          </label>
          {authError && <p className="auth-error" role="alert">{authError}</p>}
          <button className="auth-submit" type="submit" disabled={authBusy || !isSupabaseConfigured}>
            {authBusy ? "Please wait..." : authMode === "signup" ? "Create account" : "Log in"}
          </button>
          {!isSupabaseConfigured && <p className="auth-error">Supabase is not configured. Check the Vercel environment variables.</p>}
        </form>
        <p className="auth-switch">
          {authMode === "signup" ? "Already have an account?" : "New to SKILLUP?"}{" "}
          <button type="button" onClick={() => { setAuthError(""); setAuthMode(authMode === "signup" ? "login" : "signup"); }}>
            {authMode === "signup" ? "Log in" : "Create account"}
          </button>
        </p>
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
        {active === "Home" && <section className="feed-page">
          <div className="feed-tabs">{["For You", "Following", "Explore"].map(t => <button key={t} className={feedTab === t ? "feed-tab-active" : ""} onClick={() => t === "Explore" ? setActive("Explore") : setFeedTab(t)}>{t}</button>)}<button aria-label="Search" onClick={() => setActive("Explore")}><Search size={20}/></button></div>
          {sampleVideos.filter(v => feedTab !== "Following" || following.includes(v.creator)).map(video => (
            <article className="feed-video" key={video.id}>
              <div className={`feed-video-art tone-${video.tone}`}>
                <span className="feed-skill">{video.category}</span>
                <button className="feed-play" aria-label="Play sample video" onClick={() => showNotice("Sample preview only. Real video playback will be connected to video storage.")}><Play fill="currentColor" size={30}/></button>
                <div className="feed-overlay"><b>{video.skill}</b><p>Learn practical skills from our community.</p><strong>@{video.creator.replace(/\s/g, "_")}</strong></div>
              </div>
              <div className="feed-actions">
                <button aria-label="Like video" onClick={() => toggleNumber(liked, video.id, setLiked)}><Heart fill={liked.includes(video.id) ? "currentColor" : "none"}/><small>{liked.includes(video.id) ? video.likes + 1 : video.likes.toLocaleString()}</small></button>
                <button aria-label="Comment" onClick={() => showNotice("Comments will be enabled when accounts and the database are connected.")}><MessageCircle/><small>Comment</small></button>
                <button aria-label="Share" onClick={() => showNotice("Video sharing will be connected in the next stage.")}><Share2/><small>Share</small></button>
                <button aria-label="Save video" onClick={() => toggleNumber(saved, video.id, setSaved)}><Bookmark fill={saved.includes(video.id) ? "currentColor" : "none"}/><small>Save</small></button>
              </div>
              <div className="feed-follow"><b>{video.creator}</b><button onClick={() => setFollowing(old => old.includes(video.creator) ? old.filter(x => x !== video.creator) : [...old, video.creator])}>{following.includes(video.creator) ? <><Check size={14}/> Following</> : "＋ Follow"}</button></div>
            </article>
          ))}
          {feedTab === "Following" && following.length === 0 && <p className="empty-state">Follow creators to see their videos here.</p>}
        </section>}

        {active === "Explore" && <section className="page-section">
          <span className="eyebrow">FIND YOUR NEXT SKILL</span><h1 className="page-title">Explore <em>what's possible.</em></h1>
          <div className="search-box"><Search size={18}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search skills, courses or teachers..."/></div>
          <div className="chips"><span>All skills</span><span>Business</span><span>Technology</span><span>Design</span><span>Languages</span><span>Marketing</span></div>
          <h2>Popular courses</h2><div className="course-grid">{courses.filter(c => (c.title + c.category + c.teacher).toLowerCase().includes(query.toLowerCase())).map(course => <article className="course-card" key={course.title}><div className="course-art lavender"><span>{course.category}</span><BookOpen size={42}/><small>{course.duration}</small></div><div className="course-info"><h3>{course.title}</h3><p>By {course.teacher}</p><div className="course-bottom"><strong>{course.price}</strong><button className="small-button" onClick={() => showNotice("Course details and checkout will be connected to the course backend.")}>View course</button></div></div></article>)}</div>
        </section>}

        {active === "Create" && <section className="page-section create-panel"><span className="eyebrow">SHARE WHAT YOU KNOW</span><h1 className="page-title">Create. Teach. <em>Inspire.</em></h1><p className="lead">Everyone has something worth sharing. Start with a short educational video or apply to become a course teacher.</p><div className="create-grid"><article><div className="create-icon"><Video/></div><h2>Share a skill video</h2><p>Post a helpful short video. Free educational videos stay free to watch.</p><button className="button outline-button" onClick={() => showNotice("Video uploads need secure storage and account services before submission.")}><Plus size={17}/> Upload video</button></article><article><div className="create-icon"><GraduationCap/></div><h2>Apply to teach</h2><p>Build a teacher profile and submit your course ideas for review.</p><button className="button gold-button" onClick={() => showNotice("Teacher applications will be connected to the review system.")}>Apply as teacher <ChevronRight size={17}/></button></article></div></section>}

        {active === "Learn" && <section className="page-section"><span className="eyebrow">YOUR LEARNING JOURNEY</span><h1 className="page-title">Keep moving <em>forward.</em></h1><div className="learning-summary"><div><BookOpen/><strong>0</strong><span>Courses enrolled</span></div><div><Wallet/><strong>$0</strong><span>Teacher earnings</span></div><div><Award/><strong>0</strong><span>Certificates</span></div></div><h2>Discover a course</h2><div className="course-grid">{courses.map(course => <article className="course-card" key={course.title}><div className="course-art mint"><span>{course.category}</span><BookOpen size={42}/><small>{course.duration}</small></div><div className="course-info"><h3>{course.title}</h3><p>By {course.teacher}</p><div className="course-bottom"><strong>{course.price}</strong><button className="small-button" onClick={() => showNotice("Enrollment and secure payment are not connected yet.")}>Details</button></div></div></article>)}</div></section>}

        {active === "Profile" && <section className="page-section profile-section"><div className="profile-card"><div className="profile-avatar">M</div><div><span className="eyebrow">YOUR SKILLUP PROFILE</span><h1>Welcome to SKILLUP</h1><p>{signedInEmail || "Your profile, teaching journey and learning progress."}</p></div></div><div className="profile-stats"><div><b>0</b><span>Videos</span></div><div><b>{following.length}</b><span>Following</span></div><div><b>{liked.length}</b><span>Likes</span></div></div><div className="profile-links"><div><UserRound/> Account settings <ChevronRight/></div><div><Wallet/> Teacher earnings <ChevronRight/></div><div><Bookmark/> Saved videos ({saved.length}) <ChevronRight/></div><div><Settings/> Preferences <ChevronRight/></div></div><button className="button outline-button" onClick={async () => { if (!supabase) { showNotice("Supabase is not configured."); return; } const { error } = await supabase.auth.signOut(); if (error) { showNotice(error.message); return; } setSignedInEmail(""); setStarted(false); setAuthMode(null); setActive("Home"); }}>Log out</button></section>}
      </main>
      {notice && <div className="toast-message" role="status">{notice}</div>}
      <footer><div className="footer-brand"><span className="brand-mark">S</span><b>SKILL<span className="gold">UP</span></b></div><span>Learn. Share. Grow.</span><span>© 2026 SKILLUP</span></footer>
      <nav className="bottom-nav" aria-label="Mobile navigation">{nav.map(({label,icon:Icon}) => <button key={label} onClick={() => setActive(label)} className={active===label ? "bottom-item active" : "bottom-item"}><Icon size={20}/><small>{label}</small></button>)}</nav>
    </div>
  );
}
