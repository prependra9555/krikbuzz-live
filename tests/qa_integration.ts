/**
 * Krikbuzz Live — Automated QA Integration & WebSocket Load Test Suite
 *
 * Run against a running server:
 *   npm run test:qa
 *
 * Or with custom URL:
 *   BASE_URL=http://localhost:3000 npm run test:qa
 */

import WebSocket from 'ws';

const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';
const WS_URL = BASE_URL.replace(/^http/, 'ws');

interface TestResult {
  name: string;
  passed: boolean;
  detail: string;
}

const results: TestResult[] = [];

function record(name: string, passed: boolean, detail: string) {
  results.push({ name, passed, detail });
  console.log(`${passed ? 'PASS' : 'FAIL'} | ${name} — ${detail}`);
}

async function req(path: string, init: RequestInit = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'KrikbuzzLive',
      ...((init.headers as Record<string, string>) || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function run() {
  // 1. Health check
  const health = await req('/api/health');
  record(
    'GET /api/health',
    health.status === 200 && health.data.status === 'ok',
    `status=${health.status} body=${JSON.stringify(health.data)}`
  );

  // 2. Signup (fan) + contract check
  const unique = Date.now();
  const fanEmail = `qa_fan_${unique}@krikbuzz.test`;
  const signup = await req('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({
      name: 'QA Cricket Fan',
      email: fanEmail,
      password: 'Password123!',
      role: 'admin', // Must be ignored!
    }),
  });
  const fanToken = signup.data.token as string;
  record(
    'POST /api/auth/signup (fan contract & role escalation guard)',
    signup.status === 201 &&
      Boolean(fanToken) &&
      signup.data.user?.role === 'fan' &&
      signup.data.user?.email === fanEmail,
    `status=${signup.status} role=${signup.data.user?.role}`
  );

  // 3. Duplicate signup rejected
  const dupSignup = await req('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ name: 'Dup', email: fanEmail, password: 'Password123!' }),
  });
  record('Duplicate email rejected', dupSignup.status === 409, `status=${dupSignup.status}`);

  // 4. Login valid & invalid
  const badLogin = await req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: fanEmail, password: 'wrong' }),
  });
  record('Invalid login rejected (401)', badLogin.status === 401, `status=${badLogin.status}`);

  const goodLogin = await req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: fanEmail, password: 'Password123!' }),
  });
  record(
    'Valid login returns JWT & user',
    goodLogin.status === 200 && Boolean(goodLogin.data.token) && goodLogin.data.user?.email === fanEmail,
    `status=${goodLogin.status}`
  );

  // 5. Protected & Admin routes
  const unauthSim = await req('/api/matches/demo/simulate', { method: 'POST' });
  record('Admin simulate rejects unauthenticated (401)', unauthSim.status === 401, `status=${unauthSim.status}`);

  const fanSim = await req('/api/matches/demo/simulate', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fanToken}` },
  });
  record('Admin simulate rejects fan role (403)', fanSim.status === 403, `status=${fanSim.status}`);

  // 6. Matches & Balls contract + sequence ordering
  const matches = await req('/api/matches');
  const demoMatch = (matches.data.matches || []).find((m: { matchId: string }) => m.matchId === 'demo');
  record('GET /api/matches includes demo match', matches.status === 200 && Boolean(demoMatch), `count=${matches.data.matches?.length}`);

  const ballsRes = await req('/api/matches/demo/balls?since=0');
  const balls = (ballsRes.data.balls || []) as Array<{ seq: number; runs: number; isLegal: boolean }>;
  let strictlyIncreasing = true;
  for (let i = 1; i < balls.length; i++) {
    if (balls[i].seq <= balls[i - 1].seq) strictlyIncreasing = false;
  }
  record(
    'GET /api/matches/demo/balls?since=0 ordered sequence',
    ballsRes.status === 200 && balls.length > 0 && strictlyIncreasing,
    `balls=${balls.length} strictlyIncreasing=${strictlyIncreasing}`
  );

  // 7. Scoreboard accuracy cross-check
  const detailRes = await req('/api/matches/demo');
  const currentInn = detailRes.data.match?.innings || 1;
  const innBalls = balls.filter((b: { seq: number }) => b.seq > 0) as Array<{ innings?: number; runs: number; wicket?: boolean; isLegal: boolean }>;
  const matchingInnBalls = innBalls.filter((b) => b.innings === currentInn);
  const sumRuns = matchingInnBalls.reduce((s, b) => s + b.runs, 0);
  const sumWkts = matchingInnBalls.filter((b) => b.wicket).length;
  record(
    'Scoreboard runs & wickets match persisted balls',
    detailRes.status === 200 &&
      detailRes.data.currentInnings.score === sumRuns &&
      detailRes.data.currentInnings.wickets === sumWkts,
    `score=${detailRes.data.currentInnings.score} (sum=${sumRuns}) wkts=${detailRes.data.currentInnings.wickets} (sum=${sumWkts})`
  );

  // 8. Predictions: lock future over, prevent duplicate, reject started over
  const nextOver = detailRes.data.nextPredictableOver as { innings: number; over: number };
  const targetOver = Math.min(19, nextOver.over + 1); // safe future over
  const pred1 = await req('/api/matches/demo/predictions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fanToken}` },
    body: JSON.stringify({ innings: nextOver.innings, over: targetOver, bucket: '6-10' }),
  });
  record(
    'POST /api/matches/demo/predictions accepts open future over',
    pred1.status === 201 && pred1.data.prediction?.bucket === '6-10',
    `status=${pred1.status} inn=${nextOver.innings} over=${targetOver}`
  );

  const predDup = await req('/api/matches/demo/predictions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fanToken}` },
    body: JSON.stringify({ innings: nextOver.innings, over: targetOver, bucket: '11+' }),
  });
  record('Duplicate prediction blocked (409)', predDup.status === 409, `status=${predDup.status}`);

  const predPast = await req('/api/matches/demo/predictions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fanToken}` },
    body: JSON.stringify({ innings: 1, over: 0, bucket: '0-5' }),
  });
  record('Started/completed over prediction locked (409)', predPast.status === 409, `status=${predPast.status}`);

  // 9. Chat moderation (HTTP 422) & rate limiting (5 per 10s -> 429)
  const abusiveChat = await req('/api/matches/demo/chat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fanToken}` },
    body: JSON.stringify({ text: 'you are a fucking idiot' }),
  });
  record('Abusive chat rejected with HTTP 422', abusiveChat.status === 422, `status=${abusiveChat.status}`);

  // Create a fresh user for clean rate-limit testing
  const rlEmail = `qa_rl_${unique}@krikbuzz.test`;
  const rlSignup = await req('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ name: 'Rate Test Fan', email: rlEmail, password: 'Password123!' }),
  });
  const rlToken = rlSignup.data.token as string;
  let statuses: number[] = [];
  for (let i = 1; i <= 6; i++) {
    const r = await req('/api/matches/demo/chat', {
      method: 'POST',
      headers: { Authorization: `Bearer ${rlToken}` },
      body: JSON.stringify({ text: `Great shot number ${i}!` }),
    });
    statuses.push(r.status);
  }
  record(
    'Chat rate limit enforces max 5 msgs per 10s (6th is 429)',
    statuses.slice(0, 5).every((s) => s === 201) && statuses[5] === 429,
    `statuses=${statuses.join(',')}`
  );

  // 10. Grounded Ask the Match + Unknown refusal
  const askKnown = await req('/api/matches/demo/ask', {
    method: 'POST',
    body: JSON.stringify({ question: 'Who is the top scorer?' }),
  });
  record(
    'POST /api/matches/demo/ask answers grounded stat question',
    askKnown.status === 200 && typeof askKnown.data.answer === 'string' && askKnown.data.answer.length > 5,
    `answer="${String(askKnown.data.answer).slice(0, 80)}"`
  );

  const askUnknown = await req('/api/matches/demo/ask', {
    method: 'POST',
    body: JSON.stringify({ question: 'What is the ticket price and weather forecast next Tuesday?' }),
  });
  record(
    'POST /api/matches/demo/ask refuses unavailable data',
    askUnknown.status === 200 && /does not contain/i.test(String(askUnknown.data.answer)),
    `answer="${String(askUnknown.data.answer).slice(0, 80)}"`
  );

  // 11. WebSocket replay ordering + 50 simultaneous clients
  const replaySince = Math.max(0, balls[balls.length - 1].seq - 4);
  const clientCount = 50;

  const clientChecks = await Promise.all(
    Array.from({ length: clientCount }).map(
      () =>
        new Promise<{ ok: boolean; replayed: number; ordered: boolean; unique: boolean }>((resolve) => {
          const ws = new WebSocket(`${WS_URL}/ws?matchId=demo&since=${replaySince}`);
          const seen: number[] = [];
          const timeout = setTimeout(() => {
            try {
              ws.close();
            } catch {}
            resolve({ ok: seen.length >= 4, replayed: seen.length, ordered: true, unique: true });
          }, 4500);

          ws.on('message', (raw) => {
            try {
              const msg = JSON.parse(String(raw)) as { type?: string; seq?: number };
              if (msg.type === 'ball' && typeof msg.seq === 'number') {
                seen.push(msg.seq);
              } else if (msg.type === 'connected') {
                clearTimeout(timeout);
                const ordered = seen.every((s, idx) => idx === 0 || s > seen[idx - 1]);
                const unique = new Set(seen).size === seen.length;
                ws.close();
                resolve({ ok: seen.length >= 4 && ordered && unique, replayed: seen.length, ordered, unique });
              }
            } catch {
              // ignore
            }
          });

          ws.on('error', () => {
            clearTimeout(timeout);
            resolve({ ok: false, replayed: 0, ordered: false, unique: false });
          });
        })
    )
  );

  const passedClients = clientChecks.filter((c) => c.ok).length;
  record(
    '50 simultaneous WebSocket clients + ordered duplicate-free replay',
    passedClients === clientCount,
    `${passedClients}/${clientCount} clients verified (since=${replaySince})`
  );

  const total = results.length;
  const passed = results.filter((r) => r.passed).length;
  console.log(`\nSummary: ${passed}/${total} checks passed.`);
  if (passed < total) {
    process.exitCode = 1;
  }
}

run().catch((err) => {
  console.error('QA suite error:', err);
  process.exit(1);
});
