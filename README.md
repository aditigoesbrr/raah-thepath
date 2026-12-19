# RAAH (“The Path”) — Web App & Supabase Backend

A privacy-first, offline-ready emergency & support web app built from the RAAH architecture.

## Safety Disclaimer
RAAH provides guidance only and is **not** legal or medical advice. In an emergency, call **112** (Emergency), **181** (Women Helpline), or **1098** (CHILDLINE for under-18).

## Project Structure
- `index.html`, `styles.css`, `app.js`, `config.js` — Zero-build web app (works offline with vetted local data, or live with Supabase)
- `data/resources.json` — Vetted Delhi-NCR & national support centres with `source_url` and `verified_at`
- `data/documents/official-guides.json` — Official reference documents for grounded AI roadmaps
- `supabase/migrations/001_create_tables.sql` — Postgres tables (`resources`, `sources`, `documents`) + Row Level Security
- `supabase/functions/roadmap/index.ts` — Gemini-powered Edge Function with PII stripping & URL grounding
- `supabase/functions/match/index.ts` — City/category centre lookup Edge Function
- `scripts/seed.mjs` — Idempotent seed script for Supabase

## Run Locally (No Build Tools Needed)
```powershell
cd "C:\Users\Aditi Narayan Mishra\.gemini\antigravity\scratch\raah"
python -m http.server 8080
```
Then open `http://localhost:8080` in your browser.

## Connect to Supabase
1. Create a project at [supabase.com](https://supabase.com) and copy your **Project URL**, **Anon (Publishable) Key**, and **Service Role Key**.
2. Run `supabase/migrations/001_create_tables.sql` in the **Supabase SQL Editor** (or via `npx supabase db push`).
3. Seed the database (requires Node 18+):
   - Copy `.env.example` to `.env` and fill in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
   - Run `node --env-file=.env scripts/seed.mjs`.
4. Deploy Edge Functions (`roadmap`, `match`) and set secrets:
   ```bash
   npx supabase secrets set GEMINI_API_KEY=your_key GEMINI_MODEL=gemini-2.5-flash
   npx supabase functions deploy roadmap
   npx supabase functions deploy match
   ```
5. Connect the frontend either in `config.js` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`) or directly inside the app under **My Plan → Supabase Backend Connection**.
