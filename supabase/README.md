# Supabase setup for SKILLUP

1. Create a Supabase project in the founder's own account.
2. In Project Settings → API, copy the Project URL and anon/public key.
3. In Vercel → Project → Settings → Environment Variables, add:
   - VITE_SUPABASE_URL
   - VITE_SUPABASE_ANON_KEY
   Add them for Production and Preview, then redeploy.
4. In Supabase SQL Editor, run `migrations/0001_skillup_core.sql`.
5. In Supabase Storage, create a private bucket named `skillup-videos`. Do not make the bucket public until playback access rules and signed URLs are implemented.
6. Configure email confirmation and password reset in Supabase Auth.

Security notes:
- Never put the Supabase service_role key in Vercel frontend variables or GitHub.
- Payment provider secrets and webhook secrets belong only in server-side Edge Function secrets.
- Never let the browser write wallet ledger entries or mark an enrollment paid.
- The 80/20 split must be posted by a trusted payment webhook after provider-confirmed successful payment, with idempotency protection.
- Withdrawal approval and payout execution must be server-side and auditable.
- Assign the first admin role manually from the Supabase SQL editor after verifying the founder account. Never expose admin role assignment in the app.

This migration is a first schema foundation, not a complete production security audit. Review policies and add Edge Functions before accepting payments or sensitive uploads.


## Live lessons and Agora RTC

The live-lesson schema and RPCs are already provisioned in the linked Supabase project. Do not recreate these tables when adding UI features:

- `live_lesson_sessions`
- `live_lesson_bookings`
- `live_lesson_settings`

The existing `agora-token` Edge Function issues short-lived RTC tokens after validating the signed-in participant through `get_live_lesson_rtc_context`. Its source is tracked in `supabase/functions/agora-token/`; the vendored Agora token builder source is MIT-licensed and includes its license notice.

In Supabase Dashboard → Edge Functions → Secrets, configure:

- `AGORA_APP_ID`
- `AGORA_APP_CERTIFICATE`

Keep the App Certificate server-side only. Never add it to `VITE_*` variables, browser code, or GitHub. The App ID may be returned to the client as part of the Agora RTC connection configuration; the Certificate must never be returned.

The browser calls `agora-token` only after a user has a confirmed, eligible live-lesson booking. Paid sessions remain blocked until an administrator verifies the external payment reference. A separate live-session commission setting must be configured by an administrator before paid sessions can be confirmed; the course 80/20 split is not reused for live sessions.

Start with one-to-one sessions. Group classes and public workshops require separate, explicit RLS/participant policies before enabling those session types.
