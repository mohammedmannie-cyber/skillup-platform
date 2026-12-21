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
