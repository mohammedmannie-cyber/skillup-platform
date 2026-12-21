# SKILLUP — Learn. Share. Grow.

SKILLUP is a social learning platform where people learn practical skills, share educational videos, teach others, and purchase structured courses.

## Product principles
- Navy, white, and gold visual identity.
- Five primary areas: Home, Explore, Create, Learn, Profile.
- Anyone can learn and apply to teach.
- Free educational videos remain free to watch; gifts are voluntary, never forced.
- Course revenue proposal: 80% teacher / 20% SKILLUP, recorded only after confirmed payment.
- No fake wallet balances or simulated successful payments.
- Agora voice/video lessons are planned, not yet connected.
- Secure payment processing, database, video storage, moderation, and teacher verification must be implemented before production.

## Current status
This repository starts the independent frontend foundation. It is a working UI prototype using local sample content. It does **not** yet include production authentication, a database, uploads, payments, wallets, Agora calls, or admin moderation.

## Run locally
Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Build
```bash
npm run build
npm run preview
```

## Project structure
- `src/App.tsx` — app shell, navigation, and prototype screens.
- `src/styles.css` — responsive navy/white/gold design.
- `src/main.tsx` — React entry point.

## Roadmap
1. Confirm the frontend and responsive navigation.
2. Design backend schema and authentication.
3. Implement real video upload/playback and social interactions.
4. Implement teacher applications, course publishing, learning progress.
5. Add payment-provider integration and auditable 80/20 course accounting.
6. Add secure Agora token service and staged RTC features.
7. Add admin review, safety, reporting, and production monitoring.

Never commit API keys, Agora certificates, payment secrets, or user data to this repository.


## Supabase authentication

The app uses Supabase Auth for email/password sign-up and sign-in. The app sections are protected at these client-side paths:

- `/home`
- `/explore`
- `/create`
- `/learn`
- `/profile`

Unauthenticated visitors are redirected to `/login`. The root path `/` remains the public welcome screen; `/login` and `/signup` are public authentication screens.

Configure these Vite variables in Vercel (Production, Preview, and Development):

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
```

The publishable key is intended for browser use. Never put a Supabase secret or `service_role` key in frontend code or Vercel browser-exposed variables.

The database migration creates `public.profiles`, links each profile to `auth.users`, creates profiles on signup, and enables row-level security so signed-in users can read and update only their own profile. Database policies—not the UI route guard—are the final authority for data access.

In the Supabase Dashboard, ensure Email provider is enabled. Set the Site URL to `https://skillup-platform-roan.vercel.app` and add both `https://skillup-platform-roan.vercel.app/**` and `https://skillup-platform-git-feat-supabase-1f7037-mohammedmannie-cyber.vercel.app/**` to the Redirect URLs allow-list. Signup redirects to the origin the visitor is currently using. Also enable leaked-password protection under Auth password security.


## Real video uploads and playback

- User videos upload to the `skillup-videos` Supabase Storage bucket using TUS resumable uploads (6 MB chunks with retry/resume support).
- Supported uploads: MP4, WebM and MOV; maximum file size is 50 MB on the current Supabase Free plan. MP4 with H.264 video and AAC audio is recommended for broad browser and mobile playback compatibility.
- Uploaded media is stored in a per-user UUID folder. Storage policies prevent users from uploading, replacing or deleting files in another user's folder.
- Video metadata is stored in `public.videos` with row-level security. Only signed-in users can read the published feed; each user can manage only their own video rows.
- The bucket is public because these are community-feed posts. Anyone with a video URL can watch a published video; the bucket does not grant public file listing.
- The feed plays the original media with native browser controls and audio enabled. Autoplay is not forced.


## TikTok-style feed and social interactions

- The Home feed is a full-height vertical scrolling feed with mandatory snap points, automatic play/pause for the video in view, looping and a user-controlled sound toggle. Videos start muted because browsers block autoplay with sound until the viewer interacts.
- Comments are stored in `public.video_comments`, can be posted and deleted by the author or the owner of the video, and new comments are delivered to open comment sheets through Supabase Realtime.
- Likes, saved videos and follows are persisted in `public.video_likes`, `public.video_saves`, and `public.user_follows`.
- Every social table has row-level security. Users can create or remove only their own likes, saves and follows. Comment reads and writes are scoped to visible published videos.
- The video action rail shows live counts for likes, comments and followers based on Supabase records.

## Editable profiles and teacher applications

- Signed-in members can edit their full name, short biography, and country from the Profile screen.
- Profile photos accept JPG, PNG, or WebP up to 5 MB. The public avatar bucket serves direct image URLs; uploads, object listing, and deletion are scoped to the owner's UUID folder.
- Teacher applications are stored in `public.teacher_applications`. Applicants can read only their own submissions and can submit an application for their own account.
- Only one pending application is allowed per account. A rejected application can be resubmitted; an approved application remains approved.
- Teacher applications are not auto-approved. The current client has no admin review screen yet, so submitted applications remain pending until an authorized review workflow is added.
- Profile fields and teacher-application rows are protected by row-level security. Do not add client-side policies that let applicants update their own review status or review notes.

## Current implementation boundary

The Explore/Learn course cards remain sample content. Course detail pages, secure checkout, student enrolment, teacher earnings, wallet ledger, withdrawals, certificates, and administrator review tools are not yet connected. Do not represent demo course data or zero-valued counters as live records.
