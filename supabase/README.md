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
