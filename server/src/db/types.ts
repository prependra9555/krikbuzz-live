export type UserRole = 'fan' | 'admin';
export type MatchStatus = 'live' | 'upcoming' | 'completed';
export type PredictionBucket = '0-5' | '6-10' | '11+';
export type PredictionStatus = 'pending' | 'scored';
export type ModerationStatus = 'approved' | 'blocked';
export type DeliveryExtraType = 'none' | 'wide' | 'noball';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt?: string;
}

export interface MatchRecord {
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
  overs: number; // legal balls completed as cricket overs notation e.g. 3.4
  legalBalls: number;
  target: number | null;
  firstInningsScore: number | null;
  firstInningsWickets: number | null;
  firstInningsOvers: number | null;
  resultText: string | null;
  tossText: string;
  startTime: string;
  createdAt: string;
}

export interface BallRecord {
  id: string;
  matchId: string;
  seq: number;
  innings: number;
  over: number; // 0-indexed over number
  ball: number; // legal ball number within over (1..6), or current ball count for extras
  runs: number; // total runs added to team score on this delivery (batter runs + extras)
  batterRuns: number;
  extras: number;
  extraType: DeliveryExtraType;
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
  status: PredictionStatus;
  createdAt: string;
}

export interface ChatMessageRecord {
  id: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  matchId: string;
  text: string;
  moderationStatus: ModerationStatus;
  moderationReason: string | null;
  createdAt: string;
}

export interface InningsSummaryRecord {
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

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
  accuracy: number;
}

export interface DatabaseAdapter {
  readonly driver: 'mongodb' | 'sqlite';
  init(): Promise<void>;
  close(): Promise<void>;

  // Users
  createUser(input: { name: string; email: string; passwordHash: string; role: UserRole }): Promise<UserRecord>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  countUsers(): Promise<number>;
  countAdmins(): Promise<number>;
  listUsers(limit?: number): Promise<PublicUser[]>;

  // Matches
  upsertMatch(match: MatchRecord): Promise<MatchRecord>;
  findMatchById(matchId: string): Promise<MatchRecord | null>;
  listMatches(): Promise<MatchRecord[]>;
  updateMatchState(matchId: string, patch: Partial<MatchRecord>): Promise<MatchRecord | null>;

  // Balls
  insertBall(ball: Omit<BallRecord, 'id'>): Promise<BallRecord>;
  updateBallCommentary(matchId: string, seq: number, commentary: string, aiCommentary: boolean): Promise<BallRecord | null>;
  getBallsSince(matchId: string, since: number, limit?: number): Promise<BallRecord[]>;
  getAllBalls(matchId: string): Promise<BallRecord[]>;
  getLatestBall(matchId: string): Promise<BallRecord | null>;
  getLastSeq(matchId: string): Promise<number>;
  clearMatchBalls(matchId: string): Promise<void>;

  // Predictions
  createPrediction(input: {
    userId: string;
    userName: string;
    matchId: string;
    innings: number;
    over: number;
    bucket: PredictionBucket;
  }): Promise<PredictionRecord>;
  findPrediction(userId: string, matchId: string, innings: number, over: number): Promise<PredictionRecord | null>;
  getUserPredictions(userId: string, matchId?: string): Promise<PredictionRecord[]>;
  getPendingPredictionsForOver(matchId: string, innings: number, over: number): Promise<PredictionRecord[]>;
  scorePrediction(id: string, actualRuns: number, points: number): Promise<void>;
  getLeaderboard(matchId?: string, limit?: number): Promise<LeaderboardEntry[]>;
  clearMatchPredictions(matchId: string): Promise<void>;

  // Chat
  createChatMessage(input: {
    userId: string;
    userName: string;
    userRole: UserRole;
    matchId: string;
    text: string;
    moderationStatus: ModerationStatus;
    moderationReason: string | null;
  }): Promise<ChatMessageRecord>;
  getApprovedChatMessages(matchId: string, limit?: number, before?: string): Promise<ChatMessageRecord[]>;
  getRecentChatMessagesAdmin(limit?: number): Promise<ChatMessageRecord[]>;
  deleteChatMessage(id: string): Promise<boolean>;

  // Innings summaries
  saveInningsSummary(summary: Omit<InningsSummaryRecord, 'id'>): Promise<InningsSummaryRecord>;
  getInningsSummaries(matchId: string): Promise<InningsSummaryRecord[]>;
  clearMatchSummaries(matchId: string): Promise<void>;
}
