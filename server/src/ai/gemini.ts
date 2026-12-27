import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.ts';
import type { BallRecord, InningsSummaryRecord, MatchRecord } from '../db/types.ts';
import { computeInningsState } from '../simulator/engine.ts';

const GEMINI_MODEL = 'gemini-helium';

let cachedClient: GoogleGenAI | null = null;
let geminiBackoffUntil = 0;

function getAiClient(): GoogleGenAI | null {
  if (!env.geminiApiKey) return null;
  if (Date.now() < geminiBackoffUntil) return null;
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey: env.geminiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`Gemini request timed out after ${ms}ms`)), ms);
        if (timer.unref) timer.unref();
      }),
    ]);
  } catch (err) {
    // Brief backoff on timeout or network failure to keep live endpoints snappy
    geminiBackoffUntil = Date.now() + 30_000;
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function isGeminiConfigured(): boolean {
  return Boolean(env.geminiApiKey);
}

// Conservative fallback moderation patterns (used when Gemini is unavailable or as instant guard)
const ABUSIVE_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\b(fuck|fucking|fucker|shit|asshole|bastard|bitch|dick|cunt|motherfucker|madarchod|behenchod|chutiya|bhosdike|harami|randi|gandu)\b/i, reason: 'Contains abusive or profane language' },
  { pattern: /\b(kill yourself|kys|i will kill you|die in hell|murder you|bomb threat)\b/i, reason: 'Contains violent threats or harassment' },
  { pattern: /\b(nigger|faggot|retard|subhuman)\b/i, reason: 'Contains hate speech or slurs' },
  { pattern: /(https?:\/\/[^\s]+){2,}/i, reason: 'Repeated promotional links detected as spam' },
  { pattern: /\b(free crypto|guaranteed win betting|click here for cash|telegram @|whatsapp \+\d+)\b/i, reason: 'Promotional spam detected' },
  { pattern: /(.)\1{10,}/, reason: 'Excessive repeated characters detected as spam' },
];

export async function moderateChatMessage(text: string): Promise<{ allowed: boolean; reason: string | null; method: 'gemini' | 'fallback' }> {
  // Always apply fast deterministic baseline guard first
  for (const rule of ABUSIVE_PATTERNS) {
    if (rule.pattern.test(text)) {
      return { allowed: false, reason: rule.reason, method: 'fallback' };
    }
  }

  const ai = getAiClient();
  if (!ai) {
    return { allowed: true, reason: null, method: 'fallback' };
  }

  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'You are a strict live cricket fan chat moderator. Classify the message for abusive language, harassment, hate speech, threats, or spam. Friendly sports banter, excitement, and cheering are allowed. Respond with valid JSON only.',
        input: `Moderate this fan chat message: "${text.replace(/"/g, '\\"')}"`,
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              allowed: { type: 'boolean' },
              reason: { type: 'string' },
            },
            required: ['allowed', 'reason'],
          },
        },
      }),
      2500
    );
    const raw = interaction.output_text?.trim();
    if (!raw) return { allowed: true, reason: null, method: 'fallback' };
    const parsed = JSON.parse(raw) as { allowed?: boolean; reason?: string };
    if (parsed.allowed === false) {
      return {
        allowed: false,
        reason: parsed.reason || 'Blocked by AI moderation policy',
        method: 'gemini',
      };
    }
    return { allowed: true, reason: null, method: 'gemini' };
  } catch (err) {
    console.warn('[ai-moderation] Gemini unavailable, using fallback result:', (err as Error)?.message);
    return { allowed: true, reason: null, method: 'fallback' };
  }
}

let lastCommentaryAt = 0;
export async function generateBallCommentary(ball: BallRecord, match: MatchRecord): Promise<string | null> {
  const ai = getAiClient();
  if (!ai) return null;

  // Throttle async commentary enrichment to stay well within free/dev quotas
  const now = Date.now();
  if (now - lastCommentaryAt < 6500 && !ball.wicket && ball.batterRuns < 4) {
    return null;
  }
  lastCommentaryAt = now;

  try {
    const facts = {
      match: `${match.teamA} vs ${match.teamB}`,
      innings: ball.innings,
      overBall: `${ball.over}.${ball.ball}`,
      batsman: ball.batsman,
      bowler: ball.bowler,
      totalRunsOnBall: ball.runs,
      batterRuns: ball.batterRuns,
      extras: ball.extras,
      extraType: ball.extraType,
      wicket: ball.wicket,
      wicketKind: ball.wicketKind,
      dismissedBatsman: ball.dismissedBatsman,
    };

    const interaction = await withTimeout(
      ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'You are a crisp T20 cricket commentator. Write ONE short energetic sentence (max 18 words) describing ONLY the exact ball facts provided. Never invent runs, wickets, shots, scores, or players not in the input.',
        input: JSON.stringify(facts),
        generation_config: { thinking_level: 'minimal' },
        store: false,
      }),
      3000
    );
    const text = interaction.output_text?.trim().replace(/^["']|["']$/g, '');
    if (!text || text.length < 6 || text.length > 220) return null;
    return text;
  } catch {
    return null;
  }
}

function buildAuthoritativeMatchContext(match: MatchRecord, allBalls: BallRecord[]) {
  const inn1 = computeInningsState(match, allBalls, 1);
  const inn2 = match.innings >= 2 ? computeInningsState(match, allBalls, 2) : null;
  const active = inn2 || inn1;

  const allBatters = [...inn1.batters, ...(inn2?.batters || [])];
  const allBowlers = [...inn1.bowlers, ...(inn2?.bowlers || [])];

  const topScorer = [...allBatters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0] || null;
  const mostBoundaries = [...allBatters].sort(
    (a, b) => b.fours + b.sixes - (a.fours + a.sixes) || b.sixes - a.sixes
  )[0] || null;
  const bestBowler = [...allBowlers].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)[0] || null;

  const prevOverNum = Math.max(0, Math.floor(active.legalBalls / 6) - 1);
  const prevOverBalls = allBalls.filter((b) => b.innings === active.innings && b.over === prevOverNum);
  const prevOverRuns = prevOverBalls.reduce((sum, b) => sum + b.runs, 0);
  const prevOverWkts = prevOverBalls.filter((b) => b.wicket).length;

  const currentBallsRemaining = Math.max(0, match.maxOvers * 6 - active.legalBalls);
  const runsRequired =
    active.innings === 2 && match.target !== null ? Math.max(0, match.target - active.score) : null;
  const requiredRunRate =
    runsRequired !== null && currentBallsRemaining > 0
      ? Number(((runsRequired * 6) / currentBallsRemaining).toFixed(2))
      : null;

  return {
    matchId: match.matchId,
    title: match.title,
    venue: match.venue,
    status: match.status,
    toss: match.tossText,
    result: match.resultText,
    innings: active.innings,
    battingTeam: active.battingTeam,
    bowlingTeam: active.bowlingTeam,
    score: active.score,
    wickets: active.wickets,
    overs: active.overs,
    maxOvers: match.maxOvers,
    currentRunRate: active.runRate,
    target: match.target,
    runsRequired,
    ballsRemaining: currentBallsRemaining,
    requiredRunRate,
    firstInningsTotal:
      match.innings >= 2 ? `${inn1.battingTeam} ${inn1.score}/${inn1.wickets} (${inn1.overs} ov)` : null,
    striker: active.batters.find((b) => b.name === active.striker) || null,
    nonStriker: active.batters.find((b) => b.name === active.nonStriker) || null,
    currentBowler: active.bowlers.find((b) => b.name === active.bowler) || null,
    topScorer: topScorer ? `${topScorer.name} (${topScorer.runs} runs off ${topScorer.balls} balls, ${topScorer.fours} fours, ${topScorer.sixes} sixes)` : 'None yet',
    mostBoundaries: mostBoundaries
      ? `${mostBoundaries.name} (${mostBoundaries.fours + mostBoundaries.sixes} boundaries: ${mostBoundaries.fours} fours, ${mostBoundaries.sixes} sixes)`
      : 'None yet',
    bestBowler: bestBowler
      ? `${bestBowler.name} (${bestBowler.wickets}/${bestBowler.runsConceded} in ${bestBowler.overs} overs, econ ${bestBowler.economy})`
      : 'None yet',
    partnership: `${active.partnership.runs} runs off ${active.partnership.balls} balls`,
    previousOver:
      prevOverBalls.length > 0
        ? `Over ${prevOverNum + 1}: ${prevOverRuns} runs, ${prevOverWkts} wicket(s) — balls: ${prevOverBalls.map((b) => (b.wicket ? 'W' : b.extraType === 'wide' ? `${b.runs}wd` : b.extraType === 'noball' ? `${b.runs}nb` : String(b.runs))).join(', ')}`
        : 'No completed previous over yet.',
    fallOfWicketsCount: active.fallOfWickets.length,
    totalBallsRecorded: allBalls.length,
    hasRecordedBalls: allBalls.length > 0,
  };
}

function answerQuestionFromFacts(
  question: string,
  ctx: ReturnType<typeof buildAuthoritativeMatchContext>
): { answer: string; outOfScope: boolean } {
  const q = question.toLowerCase();

  // Explicitly detect out-of-scope questions not present in match data
  const outOfScopeKeywords = [
    'weather',
    'temperature',
    'ticket',
    'price',
    'salary',
    'wife',
    'girlfriend',
    'age',
    'birthday',
    'height',
    'last year',
    '2023',
    '2024',
    '2025',
    'world cup',
    'auction',
    'coach',
    'owner',
    'umpire',
    'pitch report',
    'capital of',
    'president',
    'stock',
    'crypto',
    'recipe',
  ];
  if (outOfScopeKeywords.some((kw) => q.includes(kw))) {
    return {
      answer: 'The match data does not contain the answer to that question. Try asking about scores, wickets, top scorer, current bowler, run rate, required runs, boundaries, or the previous over.',
      outOfScope: true,
    };
  }

  if (!ctx.hasRecordedBalls && ctx.status === 'upcoming') {
    return {
      answer: `This match (${ctx.title}) has not started yet. No ball-by-ball statistics are recorded in the match data.`,
      outOfScope: false,
    };
  }

  if (q.includes('top scorer') || q.includes('highest run') || q.includes('most runs') || q.includes('leading run')) {
    return { answer: `The top scorer so far is ${ctx.topScorer}.`, outOfScope: false };
  }
  if (q.includes('boundar') || q.includes('most fours') || q.includes('most six') || q.includes('4s') || q.includes('6s')) {
    return { answer: `The batter with the most boundaries is ${ctx.mostBoundaries}.`, outOfScope: false };
  }
  if (q.includes('wicket')) {
    return {
      answer: `${ctx.wickets} wicket${ctx.wickets === 1 ? '' : 's'} ${ctx.wickets === 1 ? 'has' : 'have'} fallen in innings ${ctx.innings}. ${ctx.battingTeam} is at ${ctx.score}/${ctx.wickets} in ${ctx.overs} overs.`,
      outOfScope: false,
    };
  }
  if (q.includes('required run rate') || q.includes('rrr')) {
    if (ctx.requiredRunRate === null) {
      return {
        answer: `Required run rate is not applicable yet because this is innings ${ctx.innings} and no chase target is active.`,
        outOfScope: false,
      };
    }
    return {
      answer: `The required run rate is ${ctx.requiredRunRate}, with ${ctx.runsRequired} runs needed from ${ctx.ballsRemaining} balls.`,
      outOfScope: false,
    };
  }
  if (q.includes('required') || q.includes('need to win') || q.includes('target') || q.includes('chase')) {
    if (ctx.target === null || ctx.runsRequired === null) {
      return {
        answer: `No target has been set yet because ${ctx.battingTeam} is currently batting in the first innings (${ctx.score}/${ctx.wickets} in ${ctx.overs} overs).`,
        outOfScope: false,
      };
    }
    return {
      answer: `${ctx.battingTeam} needs ${ctx.runsRequired} more runs from ${ctx.ballsRemaining} balls to reach the target of ${ctx.target} (RRR: ${ctx.requiredRunRate}).`,
      outOfScope: false,
    };
  }
  if (q.includes('run rate') || q.includes('crr')) {
    return {
      answer: `The current run rate for ${ctx.battingTeam} is ${ctx.currentRunRate} (${ctx.score}/${ctx.wickets} in ${ctx.overs} overs).`,
      outOfScope: false,
    };
  }
  if (q.includes('previous over') || q.includes('last over') || q.includes('prev over')) {
    return { answer: ctx.previousOver, outOfScope: false };
  }
  if (q.includes('who is bowling') || q.includes('current bowler')) {
    if (!ctx.currentBowler) {
      return { answer: 'No current bowler data is available yet.', outOfScope: false };
    }
    return {
      answer: `${ctx.currentBowler.name} is currently bowling (${ctx.currentBowler.wickets}/${ctx.currentBowler.runsConceded} in ${ctx.currentBowler.overs} overs, economy ${ctx.currentBowler.economy}).`,
      outOfScope: false,
    };
  }
  if (q.includes('best bowler') || q.includes('most wickets') || q.includes('leading wicket')) {
    return { answer: `The best bowling performance so far is ${ctx.bestBowler}.`, outOfScope: false };
  }
  if (q.includes('who is batting') || q.includes('on strike') || q.includes('crease') || q.includes('batsmen')) {
    const s = ctx.striker ? `${ctx.striker.name} (${ctx.striker.runs}* off ${ctx.striker.balls})` : 'N/A';
    const ns = ctx.nonStriker ? `${ctx.nonStriker.name} (${ctx.nonStriker.runs}* off ${ctx.nonStriker.balls})` : 'N/A';
    return { answer: `Currently batting: ${s} on strike and ${ns} at the non-striker's end. Partnership: ${ctx.partnership}.`, outOfScope: false };
  }
  if (q.includes('score') || q.includes('status') || q.includes('summary')) {
    return {
      answer: `${ctx.battingTeam} is ${ctx.score}/${ctx.wickets} after ${ctx.overs} overs (CRR: ${ctx.currentRunRate}). Top scorer: ${ctx.topScorer}.`,
      outOfScope: false,
    };
  }
  if (q.includes('venue') || q.includes('where')) {
    return { answer: `This match is being played at ${ctx.venue}.`, outOfScope: false };
  }
  if (q.includes('toss')) {
    return { answer: ctx.toss, outOfScope: false };
  }

  return {
    answer: 'The match data does not contain the answer to that specific question. Ask about the score, wickets, top scorer, current bowler, run rate, required runs, boundaries, partnership, or previous over.',
    outOfScope: true,
  };
}

export async function askTheMatch(
  question: string,
  match: MatchRecord,
  allBalls: BallRecord[]
): Promise<{ answer: string; source: 'gemini' | 'database' }> {
  const ctx = buildAuthoritativeMatchContext(match, allBalls);
  const deterministic = answerQuestionFromFacts(question, ctx);

  // Immediately refuse clearly out-of-scope questions so AI can never hallucinate
  if (deterministic.outOfScope) {
    return { answer: deterministic.answer, source: 'database' };
  }

  const ai = getAiClient();
  if (!ai) {
    return { answer: deterministic.answer, source: 'database' };
  }

  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'You are the Krikbuzz Live match data assistant. Answer ONLY using the exact JSON match data provided. NEVER invent or estimate any player, score, statistic, or event. If the JSON does not directly answer the question, reply exactly: "The match data does not contain the answer to that question." Keep answers concise (1-2 short sentences).',
        input: `Match data JSON:\n${JSON.stringify(ctx)}\n\nUser question: ${question}`,
        generation_config: { thinking_level: 'minimal' },
        store: false,
      }),
      3000
    );
    const text = interaction.output_text?.trim();
    if (!text) return { answer: deterministic.answer, source: 'database' };
    return { answer: text, source: 'gemini' };
  } catch {
    return { answer: deterministic.answer, source: 'database' };
  }
}

export async function generateInningsSummaryData(
  match: MatchRecord,
  allBalls: BallRecord[],
  innings: number
): Promise<Omit<InningsSummaryRecord, 'id'>> {
  const inn = computeInningsState(match, allBalls, innings);
  const topBat = [...inn.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const bestBowl = [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)[0];

  const topScorer = topBat ? `${topBat.name} — ${topBat.runs} (${topBat.balls} balls)` : 'No runs scored';
  const bestBowling = bestBowl
    ? `${bestBowl.name} — ${bestBowl.wickets}/${bestBowl.runsConceded} (${bestBowl.overs} ov)`
    : 'No bowling figures';

  const innBalls = allBalls.filter((b) => b.innings === innings);
  const overTotals = new Map<number, number>();
  for (const b of innBalls) {
    overTotals.set(b.over, (overTotals.get(b.over) || 0) + b.runs);
  }
  const biggestOver = Array.from(overTotals.entries()).sort((a, b) => b[1] - a[1])[0];
  const totalFours = innBalls.filter((b) => b.batterRuns === 4).length;
  const totalSixes = innBalls.filter((b) => b.batterRuns === 6).length;

  const fallbackHighlights = [
    `${inn.battingTeam} posted ${inn.score}/${inn.wickets} in ${inn.overs} overs at a run rate of ${inn.runRate}.`,
    `Boundary tally included ${totalFours} fours and ${totalSixes} sixes.`,
    biggestOver
      ? `Most productive over was over ${biggestOver[0] + 1} with ${biggestOver[1]} runs.`
      : `Completed ${inn.overs} overs of innings ${innings}.`,
  ];

  const turningPoint =
    inn.fallOfWickets.length > 0
      ? `Wicket of ${inn.fallOfWickets[inn.fallOfWickets.length - 1].batsman} at ${inn.fallOfWickets[inn.fallOfWickets.length - 1].score}/${inn.fallOfWickets[inn.fallOfWickets.length - 1].wicketNumber} (${inn.fallOfWickets[inn.fallOfWickets.length - 1].overs} ov).`
      : biggestOver
      ? `Acceleration in over ${biggestOver[0] + 1} (${biggestOver[1]} runs).`
      : `${inn.battingTeam} maintained steady scoring throughout.`;

  const ai = getAiClient();
  if (!ai) {
    return {
      matchId: match.matchId,
      innings,
      battingTeam: inn.battingTeam,
      score: inn.score,
      wickets: inn.wickets,
      overs: inn.overs,
      highlights: fallbackHighlights,
      topScorer,
      bestBowling,
      turningPoint,
      source: 'computed',
      createdAt: new Date().toISOString(),
    };
  }

  try {
    const factPayload = {
      battingTeam: inn.battingTeam,
      score: inn.score,
      wickets: inn.wickets,
      overs: inn.overs,
      runRate: inn.runRate,
      topScorer,
      bestBowling,
      totalFours,
      totalSixes,
      biggestOver: biggestOver ? `Over ${biggestOver[0] + 1}: ${biggestOver[1]} runs` : null,
      fallOfWickets: inn.fallOfWickets,
    };

    const interaction = await withTimeout(
      ai.interactions.create({
        model: GEMINI_MODEL,
        system_instruction:
          'Summarize this completed cricket innings using ONLY the provided facts. Do not invent any player, run, wicket, or event. Return JSON with exactly 3 short highlights and 1 short turningPoint sentence.',
        input: JSON.stringify(factPayload),
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              highlights: { type: 'array', items: { type: 'string' } },
              turningPoint: { type: 'string' },
            },
            required: ['highlights', 'turningPoint'],
          },
        },
      }),
      3500
    );
    const raw = interaction.output_text?.trim();
    if (raw) {
      const parsed = JSON.parse(raw) as { highlights?: string[]; turningPoint?: string };
      return {
        matchId: match.matchId,
        innings,
        battingTeam: inn.battingTeam,
        score: inn.score,
        wickets: inn.wickets,
        overs: inn.overs,
        highlights:
          Array.isArray(parsed.highlights) && parsed.highlights.length > 0
            ? parsed.highlights.slice(0, 3)
            : fallbackHighlights,
        topScorer,
        bestBowling,
        turningPoint: parsed.turningPoint || turningPoint,
        source: 'gemini',
        createdAt: new Date().toISOString(),
      };
    }
  } catch {
    // Fallback cleanly below
  }

  return {
    matchId: match.matchId,
    innings,
    battingTeam: inn.battingTeam,
    score: inn.score,
    wickets: inn.wickets,
    overs: inn.overs,
    highlights: fallbackHighlights,
    topScorer,
    bestBowling,
    turningPoint,
    source: 'computed',
    createdAt: new Date().toISOString(),
  };
}
