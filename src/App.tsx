import { useEffect, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase, isSupabaseConfigured } from "./lib/supabase";
import {
  Award, BookOpen, Bookmark, Check, ChevronRight, Compass, GraduationCap,
  Heart, House, Menu, MessageCircle, Play, Plus, Search, Settings, Share2,
  UserRound, Video, Wallet, X
} from "lucide-react";

type Tab = "Home" | "Explore" | "Create" | "Learn" | "Profile";
type VideoItem = { id: number; creator: string; skill: string; category: string; likes: number; tone: string };

const TAB_ROUTES: Record<Tab, string> = {
  Home: "/home", Explore: "/explore", Create: "/create", Learn: "/learn", Profile: "/profile",
};
const ROUTE_TABS: Record<string, Tab> = {
  "/home": "Home", "/explore": "Explore", "/create": "Create", "/learn": "Learn", "/profile": "Profile",
};
const PUBLIC_PATHS = ["/", "/login", "/signup"];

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
  const [authMode, setAuthMode] = useState<"login" | "signup" | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authMessage, setAuthMessage] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [signedInEmail, setSignedInEmail] = useState("");
  const [currentPath, setCurrentPath] = useState(() => window.location.pathname);
  const [active, setActiveState] = useState<Tab>(() => ROUTE_TABS[window.location.pathname] ?? "Home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [liked, setLiked] = useState<number[]>([]);
  const [saved, setSaved] = useState<number[]>([]);
  const [following, setFollowing] = useState<string[]>([]);
  const [feedTab, setFeedTab] = useState("For You");
  const [notice, setNotice] = useState("");

  const navigate = (path: string, replace = false) => {
    if (replace) window.history.replaceState({}, "", path);
    else window.history.pushState({}, "", path);
    setCurrentPath(path);
  };

  const setActive = (tab: Tab) => {
    setActiveState(tab);
    navigate(TAB_ROUTES[tab]);
  };

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }
    let mounted = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      const nextUser = session?.user ?? null;
      setAuthUser(nextUser);
      setSignedInEmail(nextUser?.email ?? "");
      setAuthReady(true);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const nextUser = data.session?.user ?? null;
      setAuthUser(nextUser);
      setSignedInEmail(nextUser?.email ?? "");
      setAuthReady(true);
    });
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const path = window.location.pathname;
      setCurrentPath(path);
      const tab = ROUTE_TABS[path];
      if (tab) setActiveState(tab);
      setAuthMode(path === "/signup" ? "signup" : path === "/login" ? "login" : null);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (authUser && (PUBLIC_PATHS.includes(currentPath) || !ROUTE_TABS[currentPath])) {
      navigate("/home", true);
      setActiveState("Home");
      setAuthMode(null);
      return;
    }
    if (!authUser && !PUBLIC_PATHS.includes(currentPath)) {
      navigate("/login", true);
      setAuthMode("login");
      return;
    }
    if (!authUser) {
      if (currentPath === "/signup") setAuthMode("signup");
      else if (currentPath === "/login") setAuthMode("login");
      else setAuthMode(null);
    } else {
      const tab = ROUTE_TABS[currentPath];
      if (tab) setActiveState(tab);
    }
  }, [authReady, authUser, currentPath]);

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthError("");
    setAuthMessage("");
    if (!supabase) {
      setAuthError("Authentication is not configured yet. Add the Supabase URL and anon key in Vercel environment variables.");
      return;
    }
    setAuthBusy(true);
    try {
      if (authMode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: displayName },
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;
        if (data.session) {
          setSignedInEmail(data.user?.email ?? email);
          navigate("/home");
        } else {
          setAuthMessage("Your account was created. Check your email to confirm it, then log in.");
          setAuthMode("login");
          navigate("/login");
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setSignedInEmail(data.user.email ?? email);
        navigate("/home");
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

  const handleSignOut = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) {
      showNotice(error.message);
      return;
    }
    setAuthMode(null);
    navigate("/");
  };

  if (!authReady) return (
    <main className="auth-screen">
      <div className="auth-card"><div className="brand-mark auth-mark">S</div><h1>Checking your session</h1><p className="auth-intro">Securely connecting to SKILLUP…</p></div>
    </main>
  );

  if (!authUser && currentPath === "/") return (
    <main className="welcome-screen">
      <div className="welcome-brand">
        <div className="welcome-book">📖<span>★</span></div>
        <h1>SKILL<span>UP</span></h1>
        <h2>LEARN. SHARE. GROW.</h2>
        <p>A social learning platform for a smarter Africa and a better world.</p>
      </div>
      <div className="graduate-art"><div className="africa-glow">AFRICA</div><div className="graduate-emoji">🎓</div></div>
      <div className="welcome-actions">
        <button onClick={() => { setAuthError(""); setAuthMessage(""); setAuthMode("signup"); navigate("/signup"); }}>Create account</button>
        <button onClick={() => { setAuthError(""); setAuthMessage(""); setAuthMode("login"); navigate("/login"); }}>Log In</button>
      </div>
    </main>
  );

  if (!authUser) return (
    <main className="auth-screen">
      <button className="auth-back" onClick={() => { setAuthMode(null); navigate("/"); }}>← Back</button>
      <section className="auth-card">
        <div className="brand-mark auth-mark">S</div>
        <span className="eyebrow">LEARN. SHARE. GROW.</span>
        <h1>{authMode === "signup" ? "Create your account" : "Welcome back"}</h1>
        <p className="auth-intro">{authMode === "signup" ? "Join the SKILLUP learning community." : "Log in to continue learning and sharing."}</p>
        {!isSupabaseConfigured && <p className="auth-warning">Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to your app's environment variables.</p>}
        {authMessage && <p className="auth-warning" role="status">{authMessage}</p>}
        {authError && <p className="auth-error" role="alert">{authError}</p>}
        <form onSubmit={submitAuth}>
          {authMode === "signup" && (
            <label htmlFor="display-name">Full name
              <input id="display-name" value={displayName} onChange={event => setDisplayName(event.target.value)} autoComplete="name" required />
            </label>
          )}
          <label htmlFor="auth-email">Email address
            <input id="auth-email" type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" required />
          </label>
          <label htmlFor="auth-password">Password
            <input id="auth-password" type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete={authMode === "signup" ? "new-password" : "current-password"} minLength={6} required />
          </label>
          <button className="auth-submit" type="submit" disabled={authBusy || !isSupabaseConfigured}>
            {authBusy ? "Please wait…" : authMode === "signup" ? "Create account" : "Log In"}
          </button>
        </form>
        <p className="auth-switch">
          {authMode === "signup" ? "Already have an account?" : "New to SKILLUP?"}
          <button type="button" onClick={() => {
            const nextMode = authMode === "signup" ? "login" : "signup";
            setAuthError("");
            setAuthMessage("");
            setAuthMode(nextMode);
            navigate(nextMode === "signup" ? "/signup" : "/login");
          }}>{authMode === "signup" ? " Log in" : " Create account"}</button>
        </p>
      </section>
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

        {active === "Profile" && <section className="page-section profile-section"><div className="profile-card"><div className="profile-avatar">M</div><div><span className="eyebrow">YOUR SKILLUP PROFILE</span><h1>{String(authUser.user_metadata.full_name || authUser.user_metadata.name || "Welcome to SKILLUP")}</h1><p>{signedInEmail || "Your SKILLUP account"}</p></div></div><div className="profile-stats"><div><b>0</b><span>Videos</span></div><div><b>{following.length}</b><span>Following</span></div><div><b>{liked.length}</b><span>Likes</span></div></div><div className="profile-links"><div><UserRound/> Account settings <ChevronRight/></div><div><Wallet/> Teacher earnings <ChevronRight/></div><div><Bookmark/> Saved videos ({saved.length}) <ChevronRight/></div><div><Settings/> Preferences <ChevronRight/></div></div><button className="small-button" onClick={handleSignOut}>Sign out</button><p className="notice">Your account is authenticated with Supabase. Protected SKILLUP pages require an active signed-in session.</p></section>}
      </main>
      {notice && <div className="toast-message" role="status">{notice}</div>}
      <footer><div className="footer-brand"><span className="brand-mark">S</span><b>SKILL<span className="gold">UP</span></b></div><span>Learn. Share. Grow.</span><span>© 2026 SKILLUP</span></footer>
      <nav className="bottom-nav" aria-label="Mobile navigation">{nav.map(({label,icon:Icon}) => <button key={label} onClick={() => setActive(label)} className={active===label ? "bottom-item active" : "bottom-item"}><Icon size={20}/><small>{label}</small></button>)}</nav>
    </div>
  );
}
