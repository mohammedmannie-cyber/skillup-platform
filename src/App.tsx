import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase, isSupabaseConfigured } from "./lib/supabase";
import {
  VIDEO_BUCKET,
  MAX_VIDEO_SIZE_BYTES,
  getVideoContentType,
  getVideoDurationSeconds,
  uploadVideoFile,
} from "./lib/video-upload";
import {
  Award, BookOpen, Bookmark, Check, ChevronRight, Compass, GraduationCap,
  Heart, House, Menu, MessageCircle, Plus, Search, Settings, Share2,
  UserRound, Video, Wallet, X, Play, Volume2, VolumeX, Trash2
} from "lucide-react";

type Tab = "Home" | "Explore" | "Create" | "Learn" | "Profile";
type VideoRow = {
  id: string;
  user_id: string;
  creator_name: string;
  title: string;
  description: string;
  category: string;
  storage_path: string;
  mime_type: string;
  file_size_bytes: number;
  duration_seconds: number | null;
  created_at: string;
};
type VideoComment = {
  id: string;
  video_id: string;
  user_id: string;
  display_name: string;
  body: string;
  created_at: string;
};
type VideoItem = VideoRow & { videoUrl: string };

const TAB_ROUTES: Record<Tab, string> = {
  Home: "/home", Explore: "/explore", Create: "/create", Learn: "/learn", Profile: "/profile",
};
const ROUTE_TABS: Record<string, Tab> = {
  "/home": "Home", "/explore": "Explore", "/create": "Create", "/learn": "Learn", "/profile": "Profile",
};
const PUBLIC_PATHS = ["/", "/login", "/signup"];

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
  const [liked, setLiked] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [following, setFollowing] = useState<string[]>([]);
  const [feedTab, setFeedTab] = useState("For You");
  const [notice, setNotice] = useState("");
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [videosLoading, setVideosLoading] = useState(true);
  const [videoLoadError, setVideoLoadError] = useState("");
  const [selectedVideo, setSelectedVideo] = useState<File | null>(null);
  const [videoTitle, setVideoTitle] = useState("");
  const [videoDescription, setVideoDescription] = useState("");
  const [videoCategory, setVideoCategory] = useState("Other");
  const [videoUploading, setVideoUploading] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState(0);
  const [videoUploadError, setVideoUploadError] = useState("");
  const feedScrollRef = useRef<HTMLDivElement | null>(null);
  const commentsRef = useRef<VideoComment[]>([]);
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({});
  const [likePending, setLikePending] = useState<string[]>([]);
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>({});
  const [followCounts, setFollowCounts] = useState<Record<string, number>>({});
  const [commentVideo, setCommentVideo] = useState<VideoItem | null>(null);
  const [comments, setComments] = useState<VideoComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentDraft, setCommentDraft] = useState("");
  const [commentSending, setCommentSending] = useState(false);
  const [commentError, setCommentError] = useState("");
  const [soundOn, setSoundOn] = useState(false);
  const [playingVideoId, setPlayingVideoId] = useState<string | null>(null);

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

  useEffect(() => {
    if (!authUser || !supabase) {
      setVideos([]);
      setVideosLoading(false);
      return;
    }

    const client = supabase;
    let active = true;
    const loadVideos = async () => {
      setVideosLoading(true);
      setVideoLoadError("");
      const { data, error } = await client
        .from("videos")
        .select("id,user_id,creator_name,title,description,category,storage_path,mime_type,file_size_bytes,duration_seconds,created_at")
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(50);

      if (!active) return;
      if (error) {
        setVideoLoadError(error.message);
        setVideos([]);
      } else {
        const rows = (data ?? []) as VideoRow[];
        const items: VideoItem[] = rows.map((row) => {
          const { data: urlData } = client.storage.from(VIDEO_BUCKET).getPublicUrl(row.storage_path);
          return { ...row, videoUrl: urlData.publicUrl };
        });
        setVideos(items);
      }
      setVideosLoading(false);
    };

    void loadVideos();
    return () => { active = false; };
  }, [authUser?.id]);

  useEffect(() => {
    if (!authUser || !supabase) {
      setLiked([]);
      setSaved([]);
      setFollowing([]);
      setLikeCounts({});
      setCommentCounts({});
      setFollowCounts({});
      return;
    }

    const client = supabase;
    let active = true;
    const videoIds = videos.map((video) => video.id);
    const creatorIds = [...new Set(videos.map((video) => video.user_id).filter((id) => id !== authUser.id))];

    const loadSocialState = async () => {
      const [likesResult, commentsResult, savesResult, followsResult, followerCountsResult] = await Promise.all([
        videoIds.length
          ? client.from("video_likes").select("video_id,user_id").in("video_id", videoIds)
          : Promise.resolve({ data: [], error: null }),
        videoIds.length
          ? client.from("video_comments").select("video_id").in("video_id", videoIds)
          : Promise.resolve({ data: [], error: null }),
        client.from("video_saves").select("video_id").eq("user_id", authUser.id),
        client.from("user_follows").select("followed_id").eq("follower_id", authUser.id),
        creatorIds.length
          ? client.from("user_follows").select("followed_id").in("followed_id", creatorIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (!active) return;
      const firstError = likesResult.error || commentsResult.error || savesResult.error || followsResult.error || followerCountsResult.error;
      if (firstError) {
        showNotice("Some social details could not load. Please refresh and try again.");
        return;
      }

      const likeRows = likesResult.data ?? [];
      const commentRows = commentsResult.data ?? [];
      const saveRows = savesResult.data ?? [];
      const followRows = followsResult.data ?? [];
      const followerRows = followerCountsResult.data ?? [];

      setLiked(likeRows.filter((row) => row.user_id === authUser.id).map((row) => row.video_id));
      setLikeCounts(likeRows.reduce<Record<string, number>>((counts, row) => {
        counts[row.video_id] = (counts[row.video_id] ?? 0) + 1;
        return counts;
      }, {}));
      setCommentCounts(commentRows.reduce<Record<string, number>>((counts, row) => {
        counts[row.video_id] = (counts[row.video_id] ?? 0) + 1;
        return counts;
      }, {}));
      setSaved(saveRows.map((row) => row.video_id));
      setFollowing(followRows.map((row) => row.followed_id));
      setFollowCounts(followerRows.reduce<Record<string, number>>((counts, row) => {
        counts[row.followed_id] = (counts[row.followed_id] ?? 0) + 1;
        return counts;
      }, {}));
    };

    void loadSocialState();
    return () => { active = false; };
  }, [authUser?.id, videos]);

  useEffect(() => {
    if (active !== "Home") return;
    const root = feedScrollRef.current;
    if (!root) return;

    const players = Array.from(root.querySelectorAll<HTMLVideoElement>("video[data-skillup-video]"));
    if (players.length === 0) return;

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const player = entry.target as HTMLVideoElement;
        if (entry.isIntersecting && entry.intersectionRatio >= 0.65) {
          players.forEach((other) => {
            if (other !== player) other.pause();
          });
          player.muted = !soundOn;
          void player.play().then(() => {
            setPlayingVideoId(player.dataset.videoId ?? null);
          }).catch(() => {
            setPlayingVideoId(null);
          });
        } else {
          player.pause();
          if (player.dataset.videoId === playingVideoId) setPlayingVideoId(null);
        }
      });
    }, { root, threshold: [0, 0.35, 0.65, 1] });

    players.forEach((player) => observer.observe(player));
    return () => observer.disconnect();
  }, [active, videos, feedTab, following, soundOn]);

  useEffect(() => {
    if (!commentVideo || !supabase) return;
    const client = supabase;
    let active = true;
    setComments([]);
    commentsRef.current = [];
    setCommentsLoading(true);
    setCommentError("");

    const loadComments = async () => {
      const { data, error } = await client
        .from("video_comments")
        .select("id,video_id,user_id,display_name,body,created_at")
        .eq("video_id", commentVideo.id)
        .order("created_at", { ascending: true })
        .limit(100);

      if (!active) return;
      if (error) {
        setCommentError(error.message);
      } else {
        const rows = (data ?? []) as VideoComment[];
        commentsRef.current = rows;
        setComments(rows);
        setCommentCounts((current) => ({ ...current, [commentVideo.id]: rows.length }));
      }
      setCommentsLoading(false);
    };

    const channel = client
      .channel(`skillup-comments-${commentVideo.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "video_comments", filter: `video_id=eq.${commentVideo.id}` },
        (payload) => {
          const incoming = payload.new as VideoComment;
          if (commentsRef.current.some((comment) => comment.id === incoming.id)) return;
          const next = [...commentsRef.current, incoming];
          commentsRef.current = next;
          setComments(next);
          setCommentCounts((current) => ({ ...current, [incoming.video_id]: (current[incoming.video_id] ?? 0) + 1 }));
        },
      )
      .subscribe();

    void loadComments();
    return () => {
      active = false;
      void client.removeChannel(channel);
    };
  }, [commentVideo?.id]);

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
  const showNotice = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(""), 5000); };

  // Verify the server-side Supabase identity before writing social actions.
  // This prevents stale client UI state from silently blocking likes or comments.
  const getVerifiedActionUser = async (): Promise<User | null> => {
    if (!supabase) {
      showNotice("SKILLUP cannot connect to its account service. Please refresh the app.");
      return null;
    }

    try {
      const { data, error } = await supabase.auth.getUser();
      if (!error && data.user) {
        if (authUser?.id !== data.user.id) {
          setAuthUser(data.user);
          setSignedInEmail(data.user.email ?? "");
        }
        return data.user;
      }

      const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
      if (!refreshError && refreshed.session?.user) {
        setAuthUser(refreshed.session.user);
        setSignedInEmail(refreshed.session.user.email ?? "");
        return refreshed.session.user;
      }

      const reason = refreshError?.message || error?.message || "No active login session.";
      showNotice(`Your login session needs attention: ${reason}. Please sign in again.`);
      setAuthUser(null);
      setSignedInEmail("");
      navigate("/login", true);
      setAuthMode("login");
      return null;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown authentication error";
      showNotice(`Could not verify your login: ${message}`);
      return null;
    }
  };

  const addCommentOnce = (comment: VideoComment) => {
    if (commentsRef.current.some((item) => item.id === comment.id)) return;
    const next = [...commentsRef.current, comment];
    commentsRef.current = next;
    setComments(next);
    setCommentCounts((current) => ({ ...current, [comment.video_id]: (current[comment.video_id] ?? 0) + 1 }));
  };

  const handleToggleLike = async (video: VideoItem) => {
    if (!supabase || likePending.includes(video.id)) return;
    setLikePending((current) => [...current, video.id]);
    try {
      const actor = await getVerifiedActionUser();
      if (!actor) return;

      const isLiked = liked.includes(video.id);
      const result = isLiked
        ? await supabase.from("video_likes").delete().eq("video_id", video.id).eq("user_id", actor.id)
        : await supabase.from("video_likes").upsert(
            { video_id: video.id, user_id: actor.id },
            { onConflict: "video_id,user_id", ignoreDuplicates: true },
          );

      if (result.error) throw result.error;

      setLiked((current) => isLiked
        ? current.filter((id) => id !== video.id)
        : current.includes(video.id) ? current : [...current, video.id]);
      setLikeCounts((current) => ({
        ...current,
        [video.id]: Math.max(0, (current[video.id] ?? 0) + (isLiked ? -1 : 1)),
      }));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown database error";
      console.error("SKILLUP like action failed", error);
      showNotice(`Your like could not be saved: ${message}`);
    } finally {
      setLikePending((current) => current.filter((id) => id !== video.id));
    }
  };

  const handleToggleSave = async (video: VideoItem) => {
    if (!supabase || !authUser) return;
    const isSaved = saved.includes(video.id);
    const result = isSaved
      ? await supabase.from("video_saves").delete().eq("video_id", video.id).eq("user_id", authUser.id)
      : await supabase.from("video_saves").insert({ video_id: video.id, user_id: authUser.id });
    if (result.error) {
      showNotice("Could not update your saved videos. Please try again.");
      return;
    }
    setSaved((current) => isSaved ? current.filter((id) => id !== video.id) : [...current, video.id]);
    showNotice(isSaved ? "Video removed from Saved." : "Video saved to your profile.");
  };

  const handleToggleFollow = async (video: VideoItem) => {
    if (!supabase || !authUser || video.user_id === authUser.id) return;
    const isFollowing = following.includes(video.user_id);
    const result = isFollowing
      ? await supabase.from("user_follows").delete().eq("follower_id", authUser.id).eq("followed_id", video.user_id)
      : await supabase.from("user_follows").insert({ follower_id: authUser.id, followed_id: video.user_id });
    if (result.error) {
      showNotice("Could not update your following list. Please try again.");
      return;
    }
    setFollowing((current) => isFollowing ? current.filter((id) => id !== video.user_id) : [...current, video.user_id]);
    setFollowCounts((current) => ({ ...current, [video.user_id]: Math.max(0, (current[video.user_id] ?? 0) + (isFollowing ? -1 : 1)) }));
  };

  const handleSendComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!commentVideo) return;
    if (!supabase) {
      setCommentError("SKILLUP cannot connect to its account service. Please refresh the app.");
      return;
    }
    const body = commentDraft.trim();
    if (!body) return;
    if (body.length > 500) {
      setCommentError("Comments must be 500 characters or fewer.");
      return;
    }

    setCommentSending(true);
    setCommentError("");
    try {
      const actor = await getVerifiedActionUser();
      if (!actor) {
        setCommentError("Your login session has expired. Please sign in again.");
        return;
      }

      const displayName = String(
        actor.user_metadata?.full_name
        || actor.user_metadata?.name
        || actor.email?.split("@")[0]
        || "SKILLUP Member"
      ).slice(0, 80);

      const { data, error } = await supabase
        .from("video_comments")
        .insert({ video_id: commentVideo.id, user_id: actor.id, display_name: displayName, body })
        .select("id,video_id,user_id,display_name,body,created_at")
        .single();

      if (error) throw error;
      addCommentOnce(data as VideoComment);
      setCommentDraft("");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown database error";
      console.error("SKILLUP comment action failed", error);
      setCommentError(`Your comment could not be sent: ${message}`);
    } finally {
      setCommentSending(false);
    }
  };

  const handleDeleteComment = async (comment: VideoComment) => {
    if (!supabase || !commentVideo) return;
    const { error } = await supabase.from("video_comments").delete().eq("id", comment.id);
    if (error) {
      setCommentError("This comment could not be deleted.");
      return;
    }
    const next = commentsRef.current.filter((item) => item.id !== comment.id);
    commentsRef.current = next;
    setComments(next);
    setCommentCounts((current) => ({ ...current, [comment.video_id]: Math.max(0, (current[comment.video_id] ?? 0) - 1) }));
  };

  const handleTogglePlayback = (videoId: string) => {
    const player = Array.from(feedScrollRef.current?.querySelectorAll<HTMLVideoElement>("video[data-skillup-video]") ?? [])
      .find((element) => element.dataset.videoId === videoId);
    if (!player) return;
    if (player.paused) {
      player.muted = !soundOn;
      void player.play().then(() => setPlayingVideoId(videoId)).catch(() => showNotice("Tap the video again to start playback."));
    } else {
      player.pause();
      setPlayingVideoId(null);
    }
  };

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    const players = Array.from(feedScrollRef.current?.querySelectorAll<HTMLVideoElement>("video[data-skillup-video]") ?? []);
    players.forEach((player) => { player.muted = !next; });
    const activePlayer = players.find((player) => player.dataset.videoId === playingVideoId);
    if (next && activePlayer) void activePlayer.play().catch(() => showNotice("Tap the video to enable sound."));
  };

  const handleOpenComments = (video: VideoItem) => {
    setCommentVideo(video);
    setCommentDraft("");
    setCommentError("");
  };

  const handleVideoFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0] ?? null;
    setSelectedVideo(file);
    setVideoUploadError("");
    if (!file) return;
    if (file.size > MAX_VIDEO_SIZE_BYTES) {
      setVideoUploadError("This video is larger than 50 MB. Please choose a smaller file.");
      setSelectedVideo(null);
      event.currentTarget.value = "";
      return;
    }
    try {
      getVideoContentType(file);
    } catch (error) {
      setVideoUploadError(error instanceof Error ? error.message : "Choose an MP4, WebM or MOV video.");
      setSelectedVideo(null);
      event.currentTarget.value = "";
    }
  };

  const handleVideoUpload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setVideoUploadError("");
    if (!supabase || !authUser) {
      setVideoUploadError("Please log in again before uploading.");
      return;
    }
    if (!selectedVideo) {
      setVideoUploadError("Choose a video file first.");
      return;
    }
    if (!videoTitle.trim()) {
      setVideoUploadError("Add a title for your video.");
      return;
    }

    setVideoUploading(true);
    setVideoUploadProgress(0);
    let uploadedPath: string | null = null;

    try {
      const durationSeconds = await getVideoDurationSeconds(selectedVideo);
      const uploadResult = await uploadVideoFile(
        selectedVideo,
        authUser.id,
        setVideoUploadProgress,
      );
      uploadedPath = uploadResult.storagePath;

      const creatorName = String(
        authUser.user_metadata.full_name
        || authUser.user_metadata.name
        || signedInEmail.split("@")[0]
        || "SKILLUP Member"
      );
      const { data, error } = await supabase
        .from("videos")
        .insert({
          user_id: authUser.id,
          creator_name: creatorName,
          title: videoTitle.trim(),
          description: videoDescription.trim(),
          category: videoCategory,
          storage_path: uploadResult.storagePath,
          mime_type: uploadResult.contentType,
          file_size_bytes: selectedVideo.size,
          duration_seconds: durationSeconds,
          status: "published",
        })
        .select("id,user_id,creator_name,title,description,category,storage_path,mime_type,file_size_bytes,duration_seconds,created_at")
        .single();

      if (error) throw error;
      const row = data as VideoRow;
      const { data: urlData } = supabase.storage.from(VIDEO_BUCKET).getPublicUrl(row.storage_path);
      setVideos((current) => [{ ...row, videoUrl: urlData.publicUrl }, ...current]);
      setVideoTitle("");
      setVideoDescription("");
      setVideoCategory("Other");
      setSelectedVideo(null);
      setVideoUploadProgress(100);
      showNotice("Your video is published and now appears in the SKILLUP feed.");
      setActive("Home");
    } catch (error) {
      if (uploadedPath && supabase) {
        await supabase.storage.from(VIDEO_BUCKET).remove([uploadedPath]).catch(() => undefined);
      }
      setVideoUploadError(error instanceof Error ? error.message : "Video upload failed. Please try again.");
    } finally {
      setVideoUploading(false);
    }
  };

  const myVideos = authUser ? videos.filter((video) => video.user_id === authUser.id) : [];
  const visibleVideos = feedTab === "Following"
    ? videos.filter((video) => following.includes(video.user_id))
    : videos;
  const savedVideos = videos.filter((video) => saved.includes(video.id));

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
    <div className={active === "Home" ? "app-shell tiktok-shell" : "app-shell"}>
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

      <main className={active === "Home" ? "main-content tiktok-main-content" : "main-content"}>
        {active === "Home" && <section className="feed-page tiktok-feed-page">
          <div className="feed-tabs tiktok-feed-tabs">
            <button className={feedTab === "For You" ? "feed-tab-active" : ""} onClick={() => setFeedTab("For You")}>For You</button>
            <button className={feedTab === "Following" ? "feed-tab-active" : ""} onClick={() => setFeedTab("Following")}>Following</button>
            <button aria-label="Explore videos" onClick={() => setActive("Explore")}><Search size={18}/></button>
          </div>
          {videosLoading && <div className="tiktok-feed-message">Loading videos…</div>}
          {videoLoadError && <div className="tiktok-feed-message tiktok-feed-error" role="alert">{videoLoadError}</div>}
          {!videosLoading && !videoLoadError && videos.length === 0 && (
            <div className="tiktok-feed-empty">
              <Video size={38}/>
              <h2>No videos yet</h2>
              <p>Be the first to teach the community something useful.</p>
              <button className="small-button" onClick={() => setActive("Create")}>Upload your first video</button>
            </div>
          )}
          {!videosLoading && !videoLoadError && feedTab === "Following" && visibleVideos.length === 0 && (
            <div className="tiktok-feed-empty">
              <Heart size={38}/>
              <h2>Your Following feed is empty</h2>
              <p>Follow creators to see their latest skill videos here.</p>
              <button className="small-button" onClick={() => setFeedTab("For You")}>Explore For You</button>
            </div>
          )}
          <div className="tiktok-feed-scroll" ref={feedScrollRef}>
            {visibleVideos.map(video => (
              <article className="tiktok-card" key={video.id}>
                <video
                  className="tiktok-video"
                  data-skillup-video="true"
                  data-video-id={video.id}
                  src={video.videoUrl}
                  playsInline
                  loop
                  muted={!soundOn}
                  preload="metadata"
                  aria-label={video.title}
                  onClick={() => handleTogglePlayback(video.id)}
                  onError={() => showNotice("This video could not be played. Try an MP4 encoded with H.264 video and AAC audio.")}
                />
                <div className="tiktok-video-shade"/>
                <div className="tiktok-video-info">
                  <span className="tiktok-category">{video.category}</span>
                  <div className="tiktok-creator-row">
                    <b>{video.creator_name}</b>
                    <span className="tiktok-follow-count">{(followCounts[video.user_id] ?? 0).toLocaleString()} followers</span>
                    {video.user_id !== authUser.id && (
                      <button
                        className={following.includes(video.user_id) ? "tiktok-follow-button following" : "tiktok-follow-button"}
                        onClick={() => void handleToggleFollow(video)}
                      >
                        {following.includes(video.user_id) ? "Following" : "Follow"}
                      </button>
                    )}
                    {video.user_id === authUser.id && <span className="tiktok-own-label">Your video</span>}
                  </div>
                  <h2>{video.title}</h2>
                  {video.description && <p>{video.description}</p>}
                  <div className="tiktok-video-footer"><span>SKILLUP · {video.category}</span><span>{video.duration_seconds ? `${Math.floor(video.duration_seconds / 60)}:${String(Math.floor(video.duration_seconds % 60)).padStart(2, "0")}` : "Skill video"}</span></div>
                </div>
                <div className="tiktok-action-rail">
                  <div className="tiktok-creator-avatar">{video.creator_name.slice(0,1).toUpperCase()}</div>
                  {video.user_id !== authUser.id && (
                    <button className="tiktok-rail-follow" aria-label={following.includes(video.user_id) ? "Unfollow creator" : "Follow creator"} onClick={() => void handleToggleFollow(video)}>
                      {following.includes(video.user_id) ? <Check size={16}/> : <Plus size={16}/>}
                    </button>
                  )}
                  <button
                    type="button"
                    className={liked.includes(video.id) ? "tiktok-action liked" : "tiktok-action"}
                    aria-label="Like video"
                    aria-pressed={liked.includes(video.id)}
                    disabled={likePending.includes(video.id)}
                    onClick={(event) => { event.preventDefault(); event.stopPropagation(); void handleToggleLike(video); }}
                  >
                    <Heart fill={liked.includes(video.id) ? "currentColor" : "none"}/>
                    <small>{(likeCounts[video.id] ?? 0).toLocaleString()}</small>
                  </button>
                  <button
                    type="button"
                    className="tiktok-action"
                    aria-label="Open comments"
                    onClick={(event) => { event.preventDefault(); event.stopPropagation(); handleOpenComments(video); }}
                  >
                    <MessageCircle/>
                    <small>{(commentCounts[video.id] ?? 0).toLocaleString()}</small>
                  </button>
                  <button className={saved.includes(video.id) ? "tiktok-action saved" : "tiktok-action"} aria-label="Save video" onClick={() => void handleToggleSave(video)}>
                    <Bookmark fill={saved.includes(video.id) ? "currentColor" : "none"}/>
                    <small>{saved.includes(video.id) ? "Saved" : "Save"}</small>
                  </button>
                  <button className="tiktok-action" aria-label="Share video" onClick={() => {
                    if (navigator.share) void navigator.share({ title: video.title, url: video.videoUrl }).catch(() => undefined);
                    else if (navigator.clipboard) void navigator.clipboard.writeText(video.videoUrl).then(() => showNotice("Video link copied."));
                    else showNotice(video.videoUrl);
                  }}>
                    <Share2/>
                    <small>Share</small>
                  </button>
                  <button className="tiktok-action tiktok-sound-button" aria-label={soundOn ? "Mute video" : "Turn on sound"} onClick={handleToggleSound}>
                    {soundOn ? <Volume2/> : <VolumeX/>}
                    <small>{soundOn ? "Sound on" : "Muted"}</small>
                  </button>
                </div>
                {playingVideoId !== video.id && (
                  <button className="tiktok-play-overlay" aria-label="Play video" onClick={() => handleTogglePlayback(video.id)}>
                    <Play fill="currentColor" size={32}/>
                  </button>
                )}
              </article>
            ))}
          </div>
        </section>}

        {active === "Explore" && <section className="page-section">
          <span className="eyebrow">FIND YOUR NEXT SKILL</span><h1 className="page-title">Explore <em>what's possible.</em></h1>
          <div className="search-box"><Search size={18}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search skills, courses or teachers..."/></div>
          <div className="chips"><span>All skills</span><span>Business</span><span>Technology</span><span>Design</span><span>Languages</span><span>Marketing</span></div>
          <h2>Popular courses</h2><div className="course-grid">{courses.filter(c => (c.title + c.category + c.teacher).toLowerCase().includes(query.toLowerCase())).map(course => <article className="course-card" key={course.title}><div className="course-art lavender"><span>{course.category}</span><BookOpen size={42}/><small>{course.duration}</small></div><div className="course-info"><h3>{course.title}</h3><p>By {course.teacher}</p><div className="course-bottom"><strong>{course.price}</strong><button className="small-button" onClick={() => showNotice("Course details and checkout will be connected to the course backend.")}>View course</button></div></div></article>)}</div>
        </section>}

        {active === "Create" && <section className="page-section create-panel">
          <span className="eyebrow">SHARE WHAT YOU KNOW</span>
          <h1 className="page-title">Create. Teach. <em>Inspire.</em></h1>
          <p className="lead">Share a short educational video with the community, or apply to become a course teacher. Uploaded videos are published to the signed-in SKILLUP feed.</p>
          <div className="video-upload-panel">
            <div className="create-icon"><Video/></div>
            <h2>Upload a skill video</h2>
            <p>Choose an MP4, WebM or MOV file. Large videos upload in resumable chunks, with progress shown below. Maximum size: 50 MB on the current Supabase Free plan. MP4 (H.264 video and AAC audio) is recommended.</p>
            <form className="video-upload-form" onSubmit={handleVideoUpload}>
              <label htmlFor="skill-video-file">Video file
                <input
                  id="skill-video-file"
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                  onChange={handleVideoFileChange}
                  disabled={videoUploading}
                  required
                />
              </label>
              {selectedVideo && <p className="selected-video-name">Selected: {selectedVideo.name} · {(selectedVideo.size / (1024 * 1024)).toFixed(1)} MB</p>}
              <label htmlFor="skill-video-title">Video title
                <input id="skill-video-title" value={videoTitle} onChange={event => setVideoTitle(event.target.value)} maxLength={140} placeholder="What will people learn?" required disabled={videoUploading}/>
              </label>
              <label htmlFor="skill-video-description">Description (optional)
                <textarea id="skill-video-description" value={videoDescription} onChange={event => setVideoDescription(event.target.value)} maxLength={500} rows={3} placeholder="Add a little context for learners…" disabled={videoUploading}/>
              </label>
              <label htmlFor="skill-video-category">Category
                <select id="skill-video-category" value={videoCategory} onChange={event => setVideoCategory(event.target.value)} disabled={videoUploading}>
                  {["Other", "Business", "Technology", "Design", "Languages", "Marketing", "Life skills"].map(category => <option key={category} value={category}>{category}</option>)}
                </select>
              </label>
              {videoUploadError && <p className="video-feedback" role="alert">{videoUploadError}</p>}
              {videoUploading && (
                <div className="upload-progress-wrap" role="status" aria-live="polite">
                  <div className="upload-progress-label"><span>Uploading video…</span><strong>{videoUploadProgress}%</strong></div>
                  <progress max={100} value={videoUploadProgress}/>
                  <small>Keep this page open until the upload is complete.</small>
                </div>
              )}
              <button className="button gold-button upload-submit" type="submit" disabled={videoUploading || !selectedVideo || !videoTitle.trim()}>
                <Plus size={17}/>{videoUploading ? "Uploading…" : "Upload and publish video"}
              </button>
            </form>
          </div>
          <div className="create-grid">
            <article>
              <div className="create-icon"><GraduationCap/></div>
              <h2>Apply to teach</h2>
              <p>Build a teacher profile and submit your course ideas for review.</p>
              <button className="button gold-button" onClick={() => showNotice("Teacher applications will be connected to the review system.")}>Apply as teacher <ChevronRight size={17}/></button>
            </article>
          </div>
        </section>}

        {active === "Learn" && <section className="page-section"><span className="eyebrow">YOUR LEARNING JOURNEY</span><h1 className="page-title">Keep moving <em>forward.</em></h1><div className="learning-summary"><div><BookOpen/><strong>0</strong><span>Courses enrolled</span></div><div><Wallet/><strong>$0</strong><span>Teacher earnings</span></div><div><Award/><strong>0</strong><span>Certificates</span></div></div><h2>Discover a course</h2><div className="course-grid">{courses.map(course => <article className="course-card" key={course.title}><div className="course-art mint"><span>{course.category}</span><BookOpen size={42}/><small>{course.duration}</small></div><div className="course-info"><h3>{course.title}</h3><p>By {course.teacher}</p><div className="course-bottom"><strong>{course.price}</strong><button className="small-button" onClick={() => showNotice("Enrollment and secure payment are not connected yet.")}>Details</button></div></div></article>)}</div></section>}

        {active === "Profile" && <section className="page-section profile-section">
          <div className="profile-card">
            <div className="profile-avatar">{(authUser.user_metadata.full_name || signedInEmail || "S").toString().slice(0,1).toUpperCase()}</div>
            <div>
              <span className="eyebrow">YOUR SKILLUP PROFILE</span>
              <h1>{String(authUser.user_metadata.full_name || authUser.user_metadata.name || "Welcome to SKILLUP")}</h1>
              <p>{signedInEmail || "Your SKILLUP account"}</p>
            </div>
          </div>
          <div className="profile-stats">
            <div><b>{myVideos.length}</b><span>Videos</span></div>
            <div><b>{following.length}</b><span>Following</span></div>
            <div><b>{liked.length}</b><span>Likes</span></div>
          </div>
          <button className="small-button profile-upload-button" onClick={() => setActive("Create")}><Plus size={16}/> Upload a video</button>
          <h2 className="my-videos-heading">Saved videos</h2>
          {savedVideos.length === 0 ? <p className="notice">Videos you save from the feed will appear here.</p> : (
            <div className="my-video-list">
              {savedVideos.map(video => (
                <div className="my-video-row" key={video.id}>
                  <Bookmark size={18}/>
                  <span>{video.title}</span>
                  <small>{video.creator_name}</small>
                </div>
              ))}
            </div>
          )}
          <h2 className="my-videos-heading">My videos</h2>
          {myVideos.length === 0 ? <p className="notice">Your uploaded videos will appear here.</p> : (
            <div className="my-video-list">
              {myVideos.map(video => (
                <div className="my-video-row" key={video.id}>
                  <Video size={18}/>
                  <span>{video.title}</span>
                  <small>{new Date(video.created_at).toLocaleDateString()}</small>
                </div>
              ))}
            </div>
          )}
          <div className="profile-links">
            <div><UserRound/> Account settings <ChevronRight/></div>
            <div><Wallet/> Teacher earnings <ChevronRight/></div>
            <div><Bookmark/> Saved videos ({saved.length}) <ChevronRight/></div>
            <div><Settings/> Preferences <ChevronRight/></div>
          </div>
          <button className="small-button" onClick={handleSignOut}>Sign out</button>
          <p className="notice">Your account is authenticated with Supabase. Your uploads are stored in your own account folder.</p>
        </section>}
      </main>

      {commentVideo && (
        <div className="comments-backdrop" role="presentation" onClick={() => setCommentVideo(null)}>
          <section
            className="comments-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={`Comments on ${commentVideo.title}`}
            onClick={(event) => event.stopPropagation()}
          >
            <header className="comments-sheet-header">
              <div>
                <h2>Comments</h2>
                <span>{(commentCounts[commentVideo.id] ?? comments.length).toLocaleString()} comments</span>
              </div>
              <button aria-label="Close comments" onClick={() => setCommentVideo(null)}><X size={21}/></button>
            </header>
            <div className="comments-list">
              {commentsLoading && <p className="comments-empty">Loading comments…</p>}
              {!commentsLoading && comments.length === 0 && (
                <div className="comments-empty">
                  <MessageCircle size={28}/>
                  <b>Start the conversation</b>
                  <span>Be the first to share a helpful thought.</span>
                </div>
              )}
              {comments.map(comment => (
                <article className="comment-item" key={comment.id}>
                  <div className="comment-avatar">{comment.display_name.slice(0,1).toUpperCase()}</div>
                  <div className="comment-body">
                    <div className="comment-meta">
                      <b>{comment.display_name}</b>
                      <time dateTime={comment.created_at}>{new Date(comment.created_at).toLocaleString()}</time>
                    </div>
                    <p>{comment.body}</p>
                  </div>
                  {(comment.user_id === authUser.id || commentVideo.user_id === authUser.id) && (
                    <button className="comment-delete" aria-label="Delete comment" onClick={() => void handleDeleteComment(comment)}><Trash2 size={15}/></button>
                  )}
                </article>
              ))}
            </div>
            {commentError && <p className="comment-error" role="alert">{commentError}</p>}
            <form className="comment-composer" onSubmit={handleSendComment}>
              <div className="comment-current-avatar">{String(authUser?.user_metadata?.full_name || signedInEmail || "S").slice(0,1).toUpperCase()}</div>
              <textarea
                value={commentDraft}
                onChange={(event) => setCommentDraft(event.target.value)}
                placeholder="Add a helpful comment…"
                rows={1}
                maxLength={500}
                aria-label="Write a comment"
                disabled={commentSending}
              />
              <button type="submit" disabled={commentSending || !commentDraft.trim()}>
                {commentSending ? "Sending…" : "Post"}
              </button>
            </form>
          </section>
        </div>
      )}
      {notice && <div className="toast-message" role="status">{notice}</div>}
      <footer><div className="footer-brand"><span className="brand-mark">S</span><b>SKILL<span className="gold">UP</span></b></div><span>Learn. Share. Grow.</span><span>© 2026 SKILLUP</span></footer>
      <nav className="bottom-nav" aria-label="Mobile navigation">{nav.map(({label,icon:Icon}) => <button key={label} onClick={() => setActive(label)} className={active===label ? "bottom-item active" : "bottom-item"}><Icon size={20}/><small>{label}</small></button>)}</nav>
    </div>
  );
}
