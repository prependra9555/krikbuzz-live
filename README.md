# Krikbuzz Live

Real-time AI cricket match centre built with React, TypeScript, Vite, Tailwind CSS, Express, WebSockets, Mongoose/MongoDB (with built-in disk-persistent SQLite fallback for zero-setup local runs), and Google Gemini.

## Key Features

- **Always-Live Demo Match (`demo`)**: Singleton backend simulator bowls a realistic T20 delivery every 3 seconds with valid strike rotation, extras (wide/no-ball), wickets, innings transitions, and strictly increasing sequence numbers.
- **Reliable WebSocket Feed (`/ws?matchId=demo&since=0`)**: Persists every delivery before broadcast, replays missed balls in ascending `seq` order on reconnect, and prevents duplicates across concurrent live events.
- **Over Predictions & Leaderboards**: One pick (`0-5`, `6-10`, `11+`) per user per innings per over. Locks when the over begins. Exact match = 10 pts, adjacent bucket = 3 pts.
- **Moderated Real-Time Fan Chat**: Server-enforced 5 messages per 10 seconds rate limit (`HTTP 429`) and Gemini + fallback moderation (`HTTP 422` for abusive/harassing/spam content).
- **Grounded Gemini AI**:
  - Asynchronous ball commentary (never blocks live scoring).
  - Database-grounded **Ask the Match** (refuses out-of-scope questions).
  - Automated **Innings Summaries** with 3 highlights, top scorer, best bowling, and turning point.
- **Admin Console (`/admin`)**: Protected server-side RBAC, one-time first-run admin setup form (locks automatically once claimed), simulator controls, chat moderation table, and fixture creation.

## Running Locally (VS Code / Windows 10/11 / macOS / Linux)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and configure any optional services:
   - `GEMINI_API_KEY`: Enables Gemini commentary, moderation, Ask the Match, and innings summaries (safe deterministic fallbacks active if unset).
   - `MONGODB_URI`: Connects Mongoose to MongoDB Atlas or local `mongod`. When omitted, Krikbuzz Live automatically persists to `./data/krikbuzz.db` via Node's built-in SQLite engine.
   - `ADMIN_EMAIL` / `ADMIN_PASSWORD`: Optional initial admin provisioning credentials.
   - `JWT_SECRET`: Optional persistent JWT signing secret.
   - `REDIS_URL`: Optional horizontal scaling configuration.
3. Start the full-stack dev server on port 3000:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000`.

## Running the Automated QA Test Suite

With the server running on port 3000:
```bash
npm run test:qa
```
This verifies:
- `GET /api/health`
- Signup/login JWT contracts, duplicate email handling, invalid credentials, and fan-to-admin privilege escalation blocking
- Ball sequence monotonicity and scoreboard math accuracy
- Prediction locking, duplicate blocking, and submission
- Chat moderation HTTP 422 rejection and 5 msgs / 10s rate limit HTTP 429
- Grounded Ask the Match & unknown-question refusal
- **50 simultaneous WebSocket clients** with ordered, duplicate-free missed-ball replay

## Production Build

```bash
npm run build
NODE_ENV=production npm start
```

See [docs/API.md](./docs/API.md) for full endpoint and WebSocket contracts.
