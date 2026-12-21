import { useState } from "react";
import {
  BookOpen, Compass, GraduationCap, House, Menu, Play, Plus,
  Search, Sparkles, UserRound, Video, Heart, Bookmark, Share2,
  Clock3, ChevronRight, Award, Wallet, Settings, X
} from "lucide-react";

type Tab = "Home" | "Explore" | "Create" | "Learn" | "Profile";

const lessons = [
  { title: "Design a professional logo", teacher: "Aminata Creative", category: "Design", level: "Beginner", price: "$10", color: "lavender", duration: "42 min" },
  { title: "Start a small business online", teacher: "Samuel Conteh", category: "Business", level: "Beginner", price: "$15", color: "peach", duration: "1h 10m" },
  { title: "Speak English with confidence", teacher: "Mariama J.", category: "Languages", level: "All levels", price: "$8", color: "mint", duration: "55 min" },
];
const videos = [
  { name: "Aminata Creative", skill: "3 simple design tips", tag: "DESIGN", color: "lavender", likes: "1.2k" },
  { name: "Samuel Conteh", skill: "One business lesson I wish I knew earlier", tag: "BUSINESS", color: "peach", likes: "856" },
  { name: "Mariama J.", skill: "Practice English every day", tag: "LANGUAGES", color: "mint", likes: "642" },
];

function App() {
  const [active, setActive] = useState<Tab>("Home");
  const [started, setStarted] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [saved, setSaved] = useState<string[]>([]);
  const [liked, setLiked] = useState<string[]>([]);
  const [query, setQuery] = useState("");

  const nav: { label: Tab; icon: typeof House }[] = [
    { label: "Home", icon: House }, { label: "Explore", icon: Compass },
    { label: "Create", icon: Plus }, { label: "Learn", icon: BookOpen },
    { label: "Profile", icon: UserRound },
  ];

  const toggle = (items: string[], value: string, setter: (next: string[]) => void) =>
    setter(items.includes(value) ? items.filter((item) => item !== value) : [...items, value]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setActive("Home")} aria-label="SKILLUP home">
          <span className="brand-mark">S</span><span>SKILL<span className="gold">UP</span><small>LEARN. SHARE. GROW.</small></span>
        </button>
        <nav className="desktop-nav" aria-label="Main navigation">
          {nav.map(({ label, icon: Icon }) => <button key={label} className={active === label ? "nav-link active" : "nav-link"} onClick={() => setActive(label)}><Icon size={17}/>{label}</button>)}
        </nav>
        <div className="top-actions"><button className="icon-button" aria-label="Search" onClick={() => setActive("Explore")}><Search size={19}/></button><button className="avatar">M</button><button className="icon-button mobile-toggle" aria-label="Open menu" onClick={() => setMobileMenu(!mobileMenu)}>{mobileMenu ? <X/> : <Menu/>}</button></div>
      </header>

      {mobileMenu && <div className="mobile-menu">{nav.map(({label,icon:Icon}) => <button key={label} onClick={() => {setActive(label);setMobileMenu(false)}}><Icon size={18}/>{label}</button>)}</div>}

      <main className="main-content">
        {active === "Home" && <>
          <section className="feed-page">
            <div className="feed-tabs"><b>For You</b><span>Following</span><span>Explore</span><Search size={19}/></div>
            {videos.map((video)=><article className={`feed-video feed-${video.color}`} key={video.name}>
              <div className="feed-video-art"><span className="feed-skill">{video.tag}</span><div className="feed-play"><Play fill="currentColor" size={30}/></div><div className="feed-overlay"><b>{video.skill}</b><p>Learn practical skills from our community.</p><strong>@{video.name.replaceAll(" ","_")}</strong></div></div>
              <div className="feed-actions"><button onClick={()=>toggle(liked,video.name,setLiked)}><Heart fill={liked.includes(video.name)?"currentColor":"none"}/><small>{liked.includes(video.name)?"Liked":video.likes}</small></button><button onClick={()=>alert("Comments will be connected when the backend is added.")}><MessageCircle/><small>Comment</small></button><button onClick={()=>alert("Sharing will be enabled in the next integration stage.")}><Share2/><small>Share</small></button><button onClick={()=>toggle(saved,video.name,setSaved)}><Bookmark fill={saved.includes(video.name)?"currentColor":"none"}/><small>Save</small></button></div>
              <div className="feed-follow"><b>{video.name}</b><button onClick={()=>alert("Follow will be saved to your account after sign-in is connected.")}>＋ Follow</button></div>
            </article>)}
          </section>
          <section className="section"><div className="section-heading"><div><span className="eyebrow">KEEP DISCOVERING</span><h2>Popular learning paths</h2></div><button className="text-link" onClick={() => setActive("Explore")}>Explore all <ChevronRight size={16}/></button></div><div className="course-grid">{lessons.map((course) => <article className="course-card" key={course.title}><div className={`course-art ${course.color}`}><span>{course.category}</span><BookOpen size={42}/><small>{course.duration}</small></div><div className="course-info"><span className="course-meta">{course.level} · {course.category}</span><h3>{course.title}</h3><p>By {course.teacher}</p><div className="course-bottom"><strong>{course.price}</strong><button className="small-button" onClick={() => setActive("Learn")}>View course</button></div></div></article>)}</div></section>
          <section className="callout"><div><span className="eyebrow">YOU HAVE SOMETHING TO TEACH</span><h2>Your knowledge can change a life.</h2><p>Share your skills, build your reputation, and earn when students buy your courses.</p></div><button className="button gold-button" onClick={() => setActive("Create")}>Start teaching <ChevronRight size={17}/></button></section>
        </>}

        {active === "Explore" && <section className="section page-section"><span className="eyebrow">FIND YOUR NEXT SKILL</span><h1 className="page-title">Explore <em>what's possible.</em></h1><div className="search-box"><Search size={18}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search skills, courses or teachers..."/></div><div className="chips"><span>All skills</span><span>Business</span><span>Technology</span><span>Design</span><span>Languages</span><span>Marketing</span></div><h2>Courses to get you started</h2><div className="course-grid">{lessons.filter(c => (c.title+c.category+c.teacher).toLowerCase().includes(query.toLowerCase())).map(course => <article className="course-card" key={course.title}><div className={`course-art ${course.color}`}><span>{course.category}</span><BookOpen size={42}/><small>{course.duration}</small></div><div className="course-info"><span className="course-meta">{course.level} · {course.category}</span><h3>{course.title}</h3><p>By {course.teacher}</p><div className="course-bottom"><strong>{course.price}</strong><button className="small-button" onClick={() => setActive("Learn")}>View course</button></div></div></article>)}</div></section>}

        {active === "Create" && <section className="page-section create-panel"><span className="eyebrow">SHARE WHAT YOU KNOW</span><h1 className="page-title">Create. Teach. <em>Inspire.</em></h1><p className="lead">Everyone has something worth sharing. Start with a short educational video or apply to become a course teacher.</p><div className="create-grid"><article><div className="create-icon"><Video/></div><h2>Share a skill video</h2><p>Post a helpful short video. Free educational videos stay free to watch.</p><button className="button outline-button" onClick={() => alert("Video uploads will be enabled after secure storage is connected.")}> <Plus size={17}/> Upload video</button></article><article><div className="create-icon"><GraduationCap/></div><h2>Apply to teach</h2><p>Build a teacher profile and submit your course ideas for review.</p><button className="button gold-button" onClick={() => alert("Teacher applications will be connected to the verified account system in the next development stage.")}>Apply as teacher <ChevronRight size={17}/></button></article></div><p className="notice">Uploads and teacher applications are prototype actions at this stage. No content is being submitted yet.</p></section>}

        {active === "Learn" && <section className="page-section"><span className="eyebrow">YOUR LEARNING JOURNEY</span><h1 className="page-title">Keep moving <em>forward.</em></h1><div className="learning-summary"><div><BookOpen/><strong>0</strong><span>Courses enrolled</span></div><div><Clock3/><strong>0h</strong><span>Learning time</span></div><div><Award/><strong>0</strong><span>Certificates</span></div></div><h2>Discover a course</h2><div className="course-grid">{lessons.map(course => <article className="course-card" key={course.title}><div className={`course-art ${course.color}`}><span>{course.category}</span><BookOpen size={42}/><small>{course.duration}</small></div><div className="course-info"><h3>{course.title}</h3><p>By {course.teacher}</p><div className="course-bottom"><strong>{course.price}</strong><button className="small-button" onClick={() => alert("Course enrollment and payment will be connected in a later stage.")}>Details</button></div></div></article>)}</div></section>}

        {active === "Profile" && <section className="page-section profile-section"><div className="profile-card"><div className="profile-avatar">M</div><div><span className="eyebrow">YOUR SKILLUP PROFILE</span><h1>Welcome to SKILLUP</h1><p>Your profile, teaching journey and learning progress will live here.</p></div></div><div className="profile-links"><div><UserRound/> Account settings <ChevronRight/></div><div><Wallet/> Teacher earnings <ChevronRight/></div><div><Bookmark/> Saved videos <ChevronRight/></div><div><Settings/> Preferences <ChevronRight/></div></div><p className="notice">Sign-in and account data will be added with the backend stage. This is not an authenticated account yet.</p></section>}
      </main>

      <section className="video-strip"><div className="section-heading"><div><span className="eyebrow">LEARN FROM THE COMMUNITY</span><h2>Fresh ideas from creators</h2></div><button className="text-link" onClick={() => setActive("Explore")}>Discover more <ChevronRight size={16}/></button></div><div className="video-grid">{videos.map(video => <article className={`video-card ${video.color}`} key={video.name}><div className="video-visual"><span className="video-tag">{video.tag}</span><div className="play-circle"><Play fill="currentColor"/></div><span className="video-caption">{video.skill}</span></div><div className="video-footer"><div><b>{video.name}</b><small>Skill creator</small></div><button aria-label={`Like ${video.name}`} className={liked.includes(video.name)?"round-action selected":"round-action"} onClick={() => toggle(liked,video.name,setLiked)}><Heart size={17}/></button><button aria-label={`Save ${video.name}`} className={saved.includes(video.name)?"round-action selected":"round-action"} onClick={() => toggle(saved,video.name,setSaved)}><Bookmark size={17}/></button><span className="like-count">{video.likes}</span></div></article>)}</div></section>
      <footer><div className="footer-brand"><span className="brand-mark">S</span><b>SKILL<span className="gold">UP</span></b></div><span>Learn. Share. Grow.</span><span>© 2026 SKILLUP</span></footer>

      <nav className="bottom-nav" aria-label="Mobile navigation">{nav.map(({label,icon:Icon}) => <button key={label} onClick={() => setActive(label)} className={active===label?"bottom-item active":"bottom-item"}><Icon size={20}/><small>{label}</small></button>)}</nav>
    </div>
  );
}

export default App;
