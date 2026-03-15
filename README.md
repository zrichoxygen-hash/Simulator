# Simulateur d'exercices

Next.js + TypeScript application for an innovation coaching simulator, with:

- Student chat interface (`/`)
- Admin dashboard (`/admin`)
- Simulation and analytics UI components
- Local mentor API endpoint used by the chat flow

## Tech stack

- Next.js 13 (Pages Router)
- React 18
- Tailwind CSS
- Recharts

## Run locally

1. Install [Node.js](https://nodejs.org/) v18+ and npm.
2. Install dependencies:

```bash
npm install
```

3. Start development server:

```bash
npm run dev
```

4. Open `http://localhost:3000`.

## Scripts

- `npm run dev`: start development server
- `npm run build`: production build
- `npm run start`: run production build
- `npm run lint`: run lint checks

## API

- `POST /api/hello`
	- Body: `{ "conversationId": string, "conversationStartedAt": string, "userId": string, "scriptReference": string, "criteria": Array<{ name, coefficient }>, "message": string, "history": Array<{ sender, text }> }`
	- Returns: `{ "reply": string }`
	- Purpose: local mentor feedback generation used by `ChatInterface`
	- Optional persistence: one row per conversation in Supabase (`upsert` on `conversation_id`)
	- KPI persistence: duration, user id, script reference, conversation status, overall weighted score, criterion scores (1..5), and criterion coefficients (1..5)

- `GET /api/admin/conversations?limit=50`
	- Returns latest conversations with KPI columns for admin dashboard

## Environment variables

Create `.env.local` in the project root:

```bash
SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_publishable_or_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_secret_server_key
SUPABASE_ANON_KEY=optional_server_fallback_anon_key
SUPABASE_CHAT_TABLE=simulation_chat_logs
OPENAI_API_KEY=your_openai_key
OPENAI_MODEL=gpt-4o-mini
```

Notes:

- Do not use `NEXT_PUBLIC_*` for sensitive keys intended only for server routes.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` must be a browser-safe key (publishable/anon), never a secret key (`sb_secret_*`).
- `SUPABASE_CHAT_TABLE` is optional. Default: `simulation_chat_logs`.
- `OPENAI_API_KEY` can also be provided in `API.env` (server-side fallback loading).
- If Supabase is not configured or table insert fails, chat still works (non-blocking persistence).

Expected table columns for one-row-per-conversation mode:

- `conversation_id` text unique
- `transcript` jsonb
- `message_count` int
- `user_id` text
- `script_reference` text
- `conversation_status` text
- `current_stage` text
- `overall_weighted_score` int
- `conversation_started_at` timestamptz
- `conversation_duration_seconds` int
- `criteria_labels` jsonb
- `criteria_scores` jsonb
- `criteria_coefficients` jsonb
- `criterion_1_coefficient` int
- `criterion_2_coefficient` int
- `criterion_3_coefficient` int
- `criterion_4_coefficient` int
- `criterion_5_coefficient` int
- `criterion_1_score` int
- `criterion_2_score` int
- `criterion_3_score` int
- `criterion_4_score` int
- `criterion_5_score` int
- `last_user_message` text
- `last_mentor_reply` text
- `updated_at` timestamptz

SQL migration file is available at:

- `design/supabase-kpi-migration.sql`

## Current status

- UI and navigation are implemented for student and admin spaces.
- Chat now calls a real local API route.
- Persistence, authentication, and external LLM integration are not implemented yet.
