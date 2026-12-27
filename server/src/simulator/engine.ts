import type { BallRecord, DeliveryExtraType, MatchRecord } from '../db/types.ts';
import { getSquadForMatch } from './teams.ts';

export interface BatterStats {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissal: string | null;
  onStrike: boolean;
}

export interface BowlerStats {
  name: string;
  legalBalls: number;
  overs: number;
  runsConceded: number;
  wickets: number;
  economy: number;
  wides: number;
  noBalls: number;
  isCurrent: boolean;
}

export interface FallOfWicket {
  wicketNumber: number;
  score: number;
  overs: number;
  batsman: string;
  kind: string;
  innings: number;
}

export interface OverChartPoint {
  over: number; // 1-indexed for display
  overIndex: number;
  innings1Runs: number | null;
  innings2Runs: number | null;
  innings1Total: number | null;
  innings2Total: number | null;
  innings1Wickets: number;
  innings2Wickets: number;
}

export interface PartnershipSummary {
  runs: number;
  balls: number;
  batters: [string, string];
}

export interface InningsState {
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  score: number;
  wickets: number;
  legalBalls: number;
  overs: number;
  runRate: number;
  striker: string;
  nonStriker: string;
  nextBatterIdx: number;
  bowler: string;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  fallOfWickets: FallOfWicket[];
  partnership: PartnershipSummary;
  currentOverBalls: BallRecord[];
  lastSixBalls: BallRecord[];
  completed: boolean;
}

export function legalBallsToOvers(legalBalls: number): number {
  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInOver = legalBalls % 6;
  return Number(`${completedOvers}.${ballsInOver}`);
}

export function calcRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function computeInningsState(match: MatchRecord, allBalls: BallRecord[], innings: number): InningsState {
  const squad = getSquadForMatch(match.matchId, match.teamA, match.teamB);
  const battingList = innings === 1 ? squad.teamABatters : squad.teamBBatters;
  const bowlingList = innings === 1 ? squad.teamBBowlers : squad.teamABowlers;
  const battingTeam = innings === 1 ? match.teamA : match.teamB;
  const bowlingTeam = innings === 1 ? match.teamB : match.teamA;

  const balls = allBalls.filter((b) => b.innings === innings).sort((a, b) => a.seq - b.seq);

  const batterMap = new Map<string, BatterStats>();
  const ensureBatter = (name: string): BatterStats => {
    let entry = batterMap.get(name);
    if (!entry) {
      entry = {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isOut: false,
        dismissal: null,
        onStrike: false,
      };
      batterMap.set(name, entry);
    }
    return entry;
  };

  const bowlerMap = new Map<string, BowlerStats>();
  const ensureBowler = (name: string): BowlerStats => {
    let entry = bowlerMap.get(name);
    if (!entry) {
      entry = {
        name,
        legalBalls: 0,
        overs: 0,
        runsConceded: 0,
        wickets: 0,
        economy: 0,
        wides: 0,
        noBalls: 0,
        isCurrent: false,
      };
      bowlerMap.set(name, entry);
    }
    return entry;
  };

  let striker = battingList[0];
  let nonStriker = battingList[1];
  let nextBatterIdx = 2;
  ensureBatter(striker);
  ensureBatter(nonStriker);

  let score = 0;
  let wickets = 0;
  let legalBalls = 0;
  let partnershipRuns = 0;
  let partnershipBalls = 0;
  const fallOfWickets: FallOfWicket[] = [];
  let lastBowler = bowlingList[0];

  for (const b of balls) {
    striker = b.batsman;
    nonStriker = b.nonStriker;
    lastBowler = b.bowler;

    const bat = ensureBatter(b.batsman);
    ensureBatter(b.nonStriker);
    const bowl = ensureBowler(b.bowler);

    score += b.runs;
    partnershipRuns += b.runs;
    bowl.runsConceded += b.runs;

    if (b.extraType === 'wide') {
      bowl.wides += 1;
    } else if (b.extraType === 'noball') {
      bowl.noBalls += 1;
      bat.balls += 1;
      bat.runs += b.batterRuns;
      if (b.batterRuns === 4) bat.fours += 1;
      if (b.batterRuns === 6) bat.sixes += 1;
      partnershipBalls += 1;
    } else {
      bat.balls += 1;
      bat.runs += b.batterRuns;
      if (b.batterRuns === 4) bat.fours += 1;
      if (b.batterRuns === 6) bat.sixes += 1;
      partnershipBalls += 1;
    }

    if (b.isLegal) {
      legalBalls += 1;
      bowl.legalBalls += 1;
    }

    if (b.wicket) {
      wickets += 1;
      bowl.wickets += 1;
      const outName = b.dismissedBatsman || b.batsman;
      const outBat = ensureBatter(outName);
      outBat.isOut = true;
      outBat.dismissal = `${b.wicketKind || 'out'} b ${b.bowler}`;
      fallOfWickets.push({
        wicketNumber: wickets,
        score,
        overs: legalBallsToOvers(legalBalls),
        batsman: outName,
        kind: b.wicketKind || 'out',
        innings,
      });
      partnershipRuns = 0;
      partnershipBalls = 0;

      if (wickets < 10 && nextBatterIdx < battingList.length) {
        const incoming = battingList[nextBatterIdx];
        nextBatterIdx += 1;
        ensureBatter(incoming);
        striker = incoming;
      }
    } else if (b.batterRuns % 2 === 1) {
      const tmp = striker;
      striker = nonStriker;
      nonStriker = tmp;
    }

    // End of over strike swap
    if (b.isLegal && legalBalls % 6 === 0 && legalBalls < match.maxOvers * 6 && wickets < 10) {
      const tmp = striker;
      striker = nonStriker;
      nonStriker = tmp;
    }
  }

  const currentOverNumber = Math.floor(legalBalls / 6);
  const nextBowler = bowlingList[currentOverNumber % bowlingList.length] || lastBowler;
  ensureBowler(nextBowler);

  const batters = Array.from(batterMap.values()).map((bat) => ({
    ...bat,
    strikeRate: bat.balls > 0 ? Number(((bat.runs / bat.balls) * 100).toFixed(1)) : 0,
    onStrike: !bat.isOut && bat.name === striker,
  }));

  const bowlers = Array.from(bowlerMap.values()).map((bowl) => ({
    ...bowl,
    overs: legalBallsToOvers(bowl.legalBalls),
    economy: bowl.legalBalls > 0 ? Number(((bowl.runsConceded * 6) / bowl.legalBalls).toFixed(2)) : 0,
    isCurrent: bowl.name === nextBowler,
  }));

  const targetHit = innings === 2 && match.target !== null && score >= match.target;
  const completed = wickets >= 10 || legalBalls >= match.maxOvers * 6 || targetHit;

  const currentOverBalls = balls.filter((b) => b.over === currentOverNumber);
  const lastSixBalls = balls.slice(-6);

  return {
    innings,
    battingTeam,
    bowlingTeam,
    score,
    wickets,
    legalBalls,
    overs: legalBallsToOvers(legalBalls),
    runRate: calcRunRate(score, legalBalls),
    striker,
    nonStriker,
    nextBatterIdx,
    bowler: nextBowler,
    batters,
    bowlers,
    fallOfWickets,
    partnership: {
      runs: partnershipRuns,
      balls: partnershipBalls,
      batters: [striker, nonStriker],
    },
    currentOverBalls,
    lastSixBalls,
    completed,
  };
}

export function buildOverChartSeries(allBalls: BallRecord[], maxOvers: number): OverChartPoint[] {
  const inn1Runs = new Map<number, number>();
  const inn2Runs = new Map<number, number>();
  const inn1Wkts = new Map<number, number>();
  const inn2Wkts = new Map<number, number>();
  let maxSeenOver = -1;

  for (const b of allBalls) {
    maxSeenOver = Math.max(maxSeenOver, b.over);
    if (b.innings === 1) {
      inn1Runs.set(b.over, (inn1Runs.get(b.over) || 0) + b.runs);
      if (b.wicket) inn1Wkts.set(b.over, (inn1Wkts.get(b.over) || 0) + 1);
    } else if (b.innings === 2) {
      inn2Runs.set(b.over, (inn2Runs.get(b.over) || 0) + b.runs);
      if (b.wicket) inn2Wkts.set(b.over, (inn2Wkts.get(b.over) || 0) + 1);
    }
  }

  const limit = Math.min(maxOvers, Math.max(0, maxSeenOver + 1));
  const series: OverChartPoint[] = [];
  let c1 = 0;
  let c2 = 0;

  for (let o = 0; o < limit; o++) {
    const r1 = inn1Runs.has(o) ? inn1Runs.get(o)! : null;
    const r2 = inn2Runs.has(o) ? inn2Runs.get(o)! : null;
    if (r1 !== null) c1 += r1;
    if (r2 !== null) c2 += r2;
    series.push({
      over: o + 1,
      overIndex: o,
      innings1Runs: r1,
      innings2Runs: r2,
      innings1Total: r1 !== null ? c1 : null,
      innings2Total: r2 !== null ? c2 : null,
      innings1Wickets: inn1Wkts.get(o) || 0,
      innings2Wickets: inn2Wkts.get(o) || 0,
    });
  }

  return series;
}

export interface GeneratedDelivery {
  batterRuns: number;
  extras: number;
  extraType: DeliveryExtraType;
  runs: number;
  isLegal: boolean;
  wicket: boolean;
  wicketKind: string | null;
  dismissedBatsman: string | null;
  commentary: string;
}

const WICKET_KINDS = ['caught', 'bowled', 'lbw', 'caught behind', 'caught at deep midwicket'];

export function generateRealisticDelivery(
  batsman: string,
  bowler: string,
  innings: number,
  legalBalls: number,
  maxOvers: number
): GeneratedDelivery {
  const overNum = Math.floor(legalBalls / 6);
  const isPowerplay = overNum < 6;
  const isDeath = overNum >= maxOvers - 4;
  const r = Math.random();

  // Weighted T20 outcomes (~8.0 - 9.2 RPO realistic scoring)
  const wProb = isDeath ? 0.08 : isPowerplay ? 0.045 : 0.055;
  const wideProb = 0.03;
  const noBallProb = 0.015;
  const sixProb = isDeath ? 0.11 : isPowerplay ? 0.075 : 0.06;
  const fourProb = isDeath ? 0.15 : isPowerplay ? 0.14 : 0.105;
  const dotProb = isDeath ? 0.17 : isPowerplay ? 0.27 : 0.24;
  const singleProb = 0.34;
  const doubleProb = 0.09;

  let acc = 0;

  if (r < (acc += wideProb)) {
    return {
      batterRuns: 0,
      extras: 1,
      extraType: 'wide',
      runs: 1,
      isLegal: false,
      wicket: false,
      wicketKind: null,
      dismissedBatsman: null,
      commentary: `Wide ball from ${bowler}, drifts down the leg side. 1 extra run.`,
    };
  }

  if (r < (acc += noBallProb)) {
    const nbBatRuns = Math.random() < 0.25 ? 4 : Math.random() < 0.55 ? 1 : 0;
    return {
      batterRuns: nbBatRuns,
      extras: 1,
      extraType: 'noball',
      runs: nbBatRuns + 1,
      isLegal: false,
      wicket: false,
      wicketKind: null,
      dismissedBatsman: null,
      commentary: `No ball called against ${bowler} for overstepping! ${nbBatRuns > 0 ? `${batsman} scores ${nbBatRuns} off it.` : 'Free hit coming up.'}`,
    };
  }

  if (r < (acc += wProb)) {
    const kind = WICKET_KINDS[Math.floor(Math.random() * WICKET_KINDS.length)];
    return {
      batterRuns: 0,
      extras: 0,
      extraType: 'none',
      runs: 0,
      isLegal: true,
      wicket: true,
      wicketKind: kind,
      dismissedBatsman: batsman,
      commentary: `WICKET! ${bowler} strikes — ${batsman} is out (${kind}) in innings ${innings}.`,
    };
  }

  if (r < (acc += sixProb)) {
    return {
      batterRuns: 6,
      extras: 0,
      extraType: 'none',
      runs: 6,
      isLegal: true,
      wicket: false,
      wicketKind: null,
      dismissedBatsman: null,
      commentary: `SIX! ${batsman} launches ${bowler} deep into the stands.`,
    };
  }

  if (r < (acc += fourProb)) {
    return {
      batterRuns: 4,
      extras: 0,
      extraType: 'none',
      runs: 4,
      isLegal: true,
      wicket: false,
      wicketKind: null,
      dismissedBatsman: null,
      commentary: `FOUR! ${batsman} threads the gap off ${bowler} to the boundary rope.`,
    };
  }

  if (r < (acc += dotProb)) {
    return {
      batterRuns: 0,
      extras: 0,
      extraType: 'none',
      runs: 0,
      isLegal: true,
      wicket: false,
      wicketKind: null,
      dismissedBatsman: null,
      commentary: `Dot ball. Tight line from ${bowler}, ${batsman} defends safely.`,
    };
  }

  if (r < (acc += singleProb)) {
    return {
      batterRuns: 1,
      extras: 0,
      extraType: 'none',
      runs: 1,
      isLegal: true,
      wicket: false,
      wicketKind: null,
      dismissedBatsman: null,
      commentary: `${batsman} works ${bowler} into the gap for a quick single.`,
    };
  }

  if (r < (acc += doubleProb)) {
    return {
      batterRuns: 2,
      extras: 0,
      extraType: 'none',
      runs: 2,
      isLegal: true,
      wicket: false,
      wicketKind: null,
      dismissedBatsman: null,
      commentary: `Good running between the wickets! ${batsman} picks up 2 runs off ${bowler}.`,
    };
  }

  return {
    batterRuns: 3,
    extras: 0,
    extraType: 'none',
    runs: 3,
    isLegal: true,
    wicket: false,
    wicketKind: null,
    dismissedBatsman: null,
    commentary: `Placed nicely into the deep by ${batsman} off ${bowler} for 3 runs.`,
  };
}
