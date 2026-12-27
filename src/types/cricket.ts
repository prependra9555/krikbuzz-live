export type UserRole = 'fan' | 'admin';
export type MatchStatus = 'live' | 'upcoming' | 'completed';
export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt?: string;
}

export interface MatchSummary {
  matchId: string;
  title: string;
  series: string;
  venue: string;
  format: string;
  teamA: string;
  teamB: string;
  teamAShort: string;
  teamBShort: string;
  teamAColor: string;
  teamBColor: string;
  status: MatchStatus;
  innings: number;
  maxOvers: number;
  score: number;
  wickets: number;
  overs: number;
  legalBalls: number;
  target: number | null;
  firstInningsScore: number | null;
  firstInningsWickets: number | null;
  firstInningsOvers: number | null;
  resultText: string | null;
  tossText: string;
  startTime: string;
  connectedViewers?: number;
}

export interface BallEvent {
  type?: 'ball';
  seq: number;
  matchId: string;
  innings: number;
  over: number;
  ball: number;
  runs: number;
  batterRuns: number;
  extras: number;
  extraType: 'none' | 'wide' | 'noball';
  isLegal: boolean;
  wicket: boolean;
  wicketKind: string | null;
  dismissedBatsman: string | null;
  batsman: string;
  nonStriker: string;
  bowler: string;
  commentary: string;
  aiCommentary: boolean;
  timestamp: string;
}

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
  bowler: string;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  fallOfWickets: FallOfWicket[];
  partnership: {
    runs: number;
    balls: number;
    batters: [string, string];
  };
  currentOverBalls: BallEvent[];
  lastSixBalls: BallEvent[];
  completed: boolean;
}

export interface OverChartPoint {
  over: number;
  overIndex: number;
  innings1Runs: number | null;
  innings2Runs: number | null;
  innings1Total: number | null;
  innings2Total: number | null;
  innings1Wickets: number;
  innings2Wickets: number;
}

export interface InningsSummary {
  id: string;
  matchId: string;
  innings: number;
  battingTeam: string;
  score: number;
  wickets: number;
  overs: number;
  highlights: string[];
  topScorer: string;
  bestBowling: string;
  turningPoint: string;
  source: 'gemini' | 'computed';
  createdAt: string;
}

export interface MatchDetail {
  match: MatchSummary;
  currentInnings: InningsState;
  innings1: InningsState;
  innings2: InningsState | null;
  requiredRuns: number | null;
  ballsRemaining: number;
  requiredRunRate: number | null;
  lastSeq: number;
  nextPredictableOver: { innings: number; over: number };
  overSeries: OverChartPoint[];
  recentBalls: BallEvent[];
  summaries: InningsSummary[];
  connectedViewers: number;
}

export interface PredictionRecord {
  id: string;
  userId: string;
  userName: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  actualRuns: number | null;
  points: number;
  status: 'pending' | 'scored';
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
  accuracy: number;
}

export interface ChatMessage {
  id: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  matchId: string;
  text: string;
  moderationStatus: 'approved' | 'blocked';
  moderationReason: string | null;
  createdAt: string;
}

export interface AdminOverview {
  metrics: {
    totalUsers: number;
    activeConnections: number;
    totalMatches: number;
    liveMatches: number;
    blockedChatCount: number;
    databaseDriver: string;
    geminiConfigured: boolean;
    redisConfigured: boolean;
  };
  simulator: {
    running: boolean;
    paused: boolean;
    intervalMs: number;
    matchId: string;
  };
  matches: MatchSummary[];
  users: User[];
  recentChat: ChatMessage[];
}
