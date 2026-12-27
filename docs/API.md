# Krikbuzz Live — API & WebSocket Reference

Base URL: `http://localhost:3000`

## Health

### `GET /api/health`
Response `200`:
```json
{ "status": "ok" }
```

## Authentication

Public signup always creates a `fan` account. Client-supplied roles are ignored.

### `POST /api/auth/signup`
Request:
```json
{ "name": "Cricket Fan", "email": "user@example.com", "password": "password123" }
```
Response `201`:
```json
{
  "token": "JWT_TOKEN",
  "user": { "id": "USER_ID", "name": "Cricket Fan", "email": "user@example.com", "role": "fan" }
}
```

### `POST /api/auth/login`
Request:
```json
{ "email": "user@example.com", "password": "password123" }
```
Response `200`: same shape as signup.

### `GET /api/auth/me` (Auth required)
Returns the authenticated user, prediction summary stats, and prediction history.

### `POST /api/auth/logout`
Clears the session cookie.

## Matches & Live Feed

### `GET /api/matches`
Returns all live, upcoming, and completed matches with live viewer counts.

### `GET /api/matches/:id`
Returns aggregated live match state: scoreboard, batsmen, bowlers, fall of wickets, partnership, run-rate progression series, recent deliveries, and innings summaries.

### `GET /api/matches/:id/balls?since=0&limit=500`
Response `200`:
```json
{
  "balls": [
    {
      "type": "ball",
      "seq": 1,
      "matchId": "demo",
      "innings": 1,
      "over": 0,
      "ball": 1,
      "runs": 1,
      "batterRuns": 1,
      "wicket": false,
      "extras": 0,
      "extraType": "none",
      "isLegal": true,
      "batsman": "Rohan Sharma",
      "nonStriker": "Ishan Kulkarni",
      "bowler": "Mohammed Siraj",
      "timestamp": "2026-12-27T00:00:00.000Z",
      "commentary": "Rohan Sharma works Mohammed Siraj into the gap for a quick single.",
      "aiCommentary": false
    }
  ]
}
```

## Predictions & Leaderboards

### `POST /api/matches/:id/predictions` (Auth required)
Request:
```json
{ "innings": 1, "over": 4, "bucket": "6-10" }
```
Rules:
- One prediction per user per innings per over (`409` on duplicates).
- Locked as soon as the over has begun (`409`).
- Exact match = `10` pts, adjacent bucket = `3` pts, miss = `0` pts.

### `GET /api/matches/:id/leaderboard`
Returns match-specific leaderboard and authenticated user rank.

### `GET /api/leaderboard`
Returns global leaderboard across all matches.

## Fan Chat

### `GET /api/matches/:id/chat?limit=80`
Returns approved match chat messages.

### `POST /api/matches/:id/chat` (Auth required)
Request:
```json
{ "text": "What a fantastic six!" }
```
- Rate limit: max `5` messages per user per `10` seconds (`429`).
- Moderation: abusive language, harassment, hate speech, threats, or spam rejected with HTTP `422`.

## Grounded AI

### `POST /api/matches/:id/ask`
Request:
```json
{ "question": "Who is the top scorer?" }
```
Response `200`:
```json
{ "answer": "...", "source": "gemini" }
```
Always reads authoritative statistics from the database first. Refuses questions outside match data.

## Admin Endpoints (Server-verified `role === "admin"`)

- `POST /api/matches/:id/simulate` — `{ action: "step" | "pause" | "resume" | "reset" | "interval", intervalMs?: number }`
- `GET /api/admin/status` — bootstrap state
- `POST /api/admin/bootstrap` — one-time initial admin claim (permanently locks after first admin exists)
- `GET /api/admin/overview` — KPIs, simulator state, users, chat moderation log
- `DELETE /api/admin/chat/:messageId` — remove chat message
- `POST /api/admin/matches` — create upcoming fixture

## WebSocket Contract

Connect to:
```
ws://<host>/ws?matchId=demo&since=0
```
On connect, the server replays all stored deliveries with `seq > since` in strictly ascending order, buffers any concurrent live deliveries, flushes only non-duplicate `seq > lastSentSeq`, and sends:
```json
{ "type": "connected", "matchId": "demo", "replayedThroughSeq": 12 }
```
Live events broadcast:
- `type: "ball"` — new delivery persisted to DB
- `type: "ball_commentary"` — async Gemini commentary update
- `type: "chat"` — approved fan chat message
- `type: "leaderboard"` — updated standings after over completion
- `type: "innings_summary"` — innings recap highlights
- `type: "innings_change"` / `"match"` / `"match_reset"` — state transitions
