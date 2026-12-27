import mongoose from 'mongoose';
import {
  BallModel,
  ChatMessageModel,
  InningsSummaryModel,
  MatchModel,
  PredictionModel,
  UserModel,
} from './mongoModels.ts';
import type {
  BallRecord,
  ChatMessageRecord,
  DatabaseAdapter,
  InningsSummaryRecord,
  LeaderboardEntry,
  MatchRecord,
  ModerationStatus,
  PredictionBucket,
  PredictionRecord,
  PublicUser,
  UserRecord,
  UserRole,
} from './types.ts';

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'string') return v;
  return new Date().toISOString();
}

export class MongoStore implements DatabaseAdapter {
  readonly driver = 'mongodb' as const;
  private readonly uri: string;

  constructor(uri: string) {
    this.uri = uri;
  }

  async init(): Promise<void> {
    await mongoose.connect(this.uri, {
      serverSelectionTimeoutMS: 8000,
    });
    await Promise.all([
      UserModel.init(),
      MatchModel.init(),
      BallModel.init(),
      PredictionModel.init(),
      ChatMessageModel.init(),
      InningsSummaryModel.init(),
    ]);
  }

  async close(): Promise<void> {
    await mongoose.disconnect();
  }

  private mapUser(doc: Record<string, unknown>): UserRecord {
    return {
      id: String(doc._id),
      name: String(doc.name),
      email: String(doc.email),
      passwordHash: String(doc.passwordHash),
      role: String(doc.role) as UserRole,
      createdAt: toIso(doc.createdAt),
    };
  }

  async createUser(input: { name: string; email: string; passwordHash: string; role: UserRole }): Promise<UserRecord> {
    try {
      const created = await UserModel.create({
        name: input.name,
        email: input.email.toLowerCase(),
        passwordHash: input.passwordHash,
        role: input.role,
      });
      return this.mapUser(created.toObject());
    } catch (err: unknown) {
      const e = err as { code?: number };
      if (e?.code === 11000) {
        const dup = new Error('An account with this email already exists') as Error & { code?: string };
        dup.code = 'DUPLICATE_KEY';
        throw dup;
      }
      throw err;
    }
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const doc = await UserModel.findOne({ email: email.toLowerCase() }).lean();
    return doc ? this.mapUser(doc as Record<string, unknown>) : null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await UserModel.findById(id).lean();
    return doc ? this.mapUser(doc as Record<string, unknown>) : null;
  }

  async countUsers(): Promise<number> {
    return UserModel.countDocuments();
  }

  async countAdmins(): Promise<number> {
    return UserModel.countDocuments({ role: 'admin' });
  }

  async listUsers(limit = 50): Promise<PublicUser[]> {
    const docs = await UserModel.find({}, { passwordHash: 0 })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    return docs.map((d) => ({
      id: String(d._id),
      name: String(d.name),
      email: String(d.email),
      role: String(d.role) as UserRole,
      createdAt: toIso(d.createdAt),
    }));
  }

  private mapMatch(doc: Record<string, unknown>): MatchRecord {
    return {
      matchId: String(doc.matchId),
      title: String(doc.title),
      series: String(doc.series),
      venue: String(doc.venue),
      format: String(doc.format),
      teamA: String(doc.teamA),
      teamB: String(doc.teamB),
      teamAShort: String(doc.teamAShort),
      teamBShort: String(doc.teamBShort),
      teamAColor: String(doc.teamAColor),
      teamBColor: String(doc.teamBColor),
      status: String(doc.status) as MatchRecord['status'],
      innings: Number(doc.innings),
      maxOvers: Number(doc.maxOvers),
      score: Number(doc.score),
      wickets: Number(doc.wickets),
      overs: Number(doc.overs),
      legalBalls: Number(doc.legalBalls),
      target: doc.target == null ? null : Number(doc.target),
      firstInningsScore: doc.firstInningsScore == null ? null : Number(doc.firstInningsScore),
      firstInningsWickets: doc.firstInningsWickets == null ? null : Number(doc.firstInningsWickets),
      firstInningsOvers: doc.firstInningsOvers == null ? null : Number(doc.firstInningsOvers),
      resultText: doc.resultText == null ? null : String(doc.resultText),
      tossText: String(doc.tossText),
      startTime: String(doc.startTime),
      createdAt: toIso(doc.createdAt),
    };
  }

  async upsertMatch(match: MatchRecord): Promise<MatchRecord> {
    const doc = await MatchModel.findOneAndUpdate(
      { matchId: match.matchId },
      { $set: match },
      { upsert: true, new: true }
    ).lean();
    return this.mapMatch(doc as Record<string, unknown>);
  }

  async findMatchById(matchId: string): Promise<MatchRecord | null> {
    const doc = await MatchModel.findOne({ matchId }).lean();
    return doc ? this.mapMatch(doc as Record<string, unknown>) : null;
  }

  async listMatches(): Promise<MatchRecord[]> {
    const docs = await MatchModel.find({}).sort({ createdAt: -1 }).lean();
    const mapped = docs.map((d) => this.mapMatch(d as Record<string, unknown>));
    const order = { live: 0, upcoming: 1, completed: 2 };
    return mapped.sort((a, b) => order[a.status] - order[b.status]);
  }

  async updateMatchState(matchId: string, patch: Partial<MatchRecord>): Promise<MatchRecord | null> {
    const doc = await MatchModel.findOneAndUpdate({ matchId }, { $set: patch }, { new: true }).lean();
    return doc ? this.mapMatch(doc as Record<string, unknown>) : null;
  }

  private mapBall(doc: Record<string, unknown>): BallRecord {
    return {
      id: String(doc._id),
      matchId: String(doc.matchId),
      seq: Number(doc.seq),
      innings: Number(doc.innings),
      over: Number(doc.over),
      ball: Number(doc.ball),
      runs: Number(doc.runs),
      batterRuns: Number(doc.batterRuns),
      extras: Number(doc.extras),
      extraType: String(doc.extraType) as BallRecord['extraType'],
      isLegal: Boolean(doc.isLegal),
      wicket: Boolean(doc.wicket),
      wicketKind: doc.wicketKind == null ? null : String(doc.wicketKind),
      dismissedBatsman: doc.dismissedBatsman == null ? null : String(doc.dismissedBatsman),
      batsman: String(doc.batsman),
      nonStriker: String(doc.nonStriker),
      bowler: String(doc.bowler),
      commentary: String(doc.commentary),
      aiCommentary: Boolean(doc.aiCommentary),
      timestamp: String(doc.timestamp),
    };
  }

  async insertBall(ball: Omit<BallRecord, 'id'>): Promise<BallRecord> {
    const doc = await BallModel.create(ball);
    return this.mapBall(doc.toObject());
  }

  async updateBallCommentary(
    matchId: string,
    seq: number,
    commentary: string,
    aiCommentary: boolean
  ): Promise<BallRecord | null> {
    const doc = await BallModel.findOneAndUpdate(
      { matchId, seq },
      { $set: { commentary, aiCommentary } },
      { new: true }
    ).lean();
    return doc ? this.mapBall(doc as Record<string, unknown>) : null;
  }

  async getBallsSince(matchId: string, since: number, limit = 500): Promise<BallRecord[]> {
    const docs = await BallModel.find({ matchId, seq: { $gt: since } })
      .sort({ seq: 1 })
      .limit(Math.min(Math.max(1, limit), 1000))
      .lean();
    return docs.map((d) => this.mapBall(d as Record<string, unknown>));
  }

  async getAllBalls(matchId: string): Promise<BallRecord[]> {
    const docs = await BallModel.find({ matchId }).sort({ seq: 1 }).lean();
    return docs.map((d) => this.mapBall(d as Record<string, unknown>));
  }

  async getLatestBall(matchId: string): Promise<BallRecord | null> {
    const doc = await BallModel.findOne({ matchId }).sort({ seq: -1 }).lean();
    return doc ? this.mapBall(doc as Record<string, unknown>) : null;
  }

  async getLastSeq(matchId: string): Promise<number> {
    const doc = await BallModel.findOne({ matchId }, { seq: 1 }).sort({ seq: -1 }).lean();
    return doc ? Number((doc as { seq: number }).seq) : 0;
  }

  async clearMatchBalls(matchId: string): Promise<void> {
    await BallModel.deleteMany({ matchId });
  }

  private mapPrediction(doc: Record<string, unknown>): PredictionRecord {
    return {
      id: String(doc._id),
      userId: String(doc.userId),
      userName: String(doc.userName),
      matchId: String(doc.matchId),
      innings: Number(doc.innings),
      over: Number(doc.over),
      bucket: String(doc.bucket) as PredictionBucket,
      actualRuns: doc.actualRuns == null ? null : Number(doc.actualRuns),
      points: Number(doc.points),
      status: String(doc.status) as PredictionRecord['status'],
      createdAt: toIso(doc.createdAt),
    };
  }

  async createPrediction(input: {
    userId: string;
    userName: string;
    matchId: string;
    innings: number;
    over: number;
    bucket: PredictionBucket;
  }): Promise<PredictionRecord> {
    try {
      const doc = await PredictionModel.create({
        ...input,
        actualRuns: null,
        points: 0,
        status: 'pending',
      });
      return this.mapPrediction(doc.toObject());
    } catch (err: unknown) {
      const e = err as { code?: number };
      if (e?.code === 11000) {
        const dup = new Error('You have already submitted a prediction for this over') as Error & { code?: string };
        dup.code = 'DUPLICATE_KEY';
        throw dup;
      }
      throw err;
    }
  }

  async findPrediction(
    userId: string,
    matchId: string,
    innings: number,
    over: number
  ): Promise<PredictionRecord | null> {
    const doc = await PredictionModel.findOne({ userId, matchId, innings, over }).lean();
    return doc ? this.mapPrediction(doc as Record<string, unknown>) : null;
  }

  async getUserPredictions(userId: string, matchId?: string): Promise<PredictionRecord[]> {
    const filter = matchId ? { userId, matchId } : { userId };
    const docs = await PredictionModel.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    return docs.map((d) => this.mapPrediction(d as Record<string, unknown>));
  }

  async getPendingPredictionsForOver(
    matchId: string,
    innings: number,
    over: number
  ): Promise<PredictionRecord[]> {
    const docs = await PredictionModel.find({ matchId, innings, over, status: 'pending' }).lean();
    return docs.map((d) => this.mapPrediction(d as Record<string, unknown>));
  }

  async scorePrediction(id: string, actualRuns: number, points: number): Promise<void> {
    await PredictionModel.findByIdAndUpdate(id, {
      $set: { actualRuns, points, status: 'scored' },
    });
  }

  async getLeaderboard(matchId?: string, limit = 50): Promise<LeaderboardEntry[]> {
    const matchStage = matchId
      ? { matchId, status: 'scored' }
      : { status: 'scored' };
    const agg = await PredictionModel.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$userId',
          username: { $first: '$userName' },
          totalPoints: { $sum: '$points' },
          correctPredictions: { $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] } },
          totalPredictions: { $sum: 1 },
        },
      },
      { $sort: { totalPoints: -1, correctPredictions: -1, totalPredictions: 1 } },
      { $limit: limit },
    ]);

    return agg.map((r, idx) => ({
      rank: idx + 1,
      userId: String(r._id),
      username: String(r.username),
      totalPoints: Number(r.totalPoints || 0),
      correctPredictions: Number(r.correctPredictions || 0),
      totalPredictions: Number(r.totalPredictions || 0),
      accuracy: r.totalPredictions > 0 ? Math.round((r.correctPredictions / r.totalPredictions) * 100) : 0,
    }));
  }

  async clearMatchPredictions(matchId: string): Promise<void> {
    await PredictionModel.deleteMany({ matchId });
  }

  private mapChat(doc: Record<string, unknown>): ChatMessageRecord {
    return {
      id: String(doc._id),
      userId: String(doc.userId),
      userName: String(doc.userName),
      userRole: String(doc.userRole) as UserRole,
      matchId: String(doc.matchId),
      text: String(doc.text),
      moderationStatus: String(doc.moderationStatus) as ModerationStatus,
      moderationReason: doc.moderationReason == null ? null : String(doc.moderationReason),
      createdAt: toIso(doc.createdAt),
    };
  }

  async createChatMessage(input: {
    userId: string;
    userName: string;
    userRole: UserRole;
    matchId: string;
    text: string;
    moderationStatus: ModerationStatus;
    moderationReason: string | null;
  }): Promise<ChatMessageRecord> {
    const doc = await ChatMessageModel.create(input);
    return this.mapChat(doc.toObject());
  }

  async getApprovedChatMessages(matchId: string, limit = 80, before?: string): Promise<ChatMessageRecord[]> {
    const filter: Record<string, unknown> = { matchId, moderationStatus: 'approved' };
    if (before) {
      filter.createdAt = { $lt: new Date(before) };
    }
    const docs = await ChatMessageModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(Math.min(Math.max(1, limit), 200))
      .lean();
    return docs.reverse().map((d) => this.mapChat(d as Record<string, unknown>));
  }

  async getRecentChatMessagesAdmin(limit = 100): Promise<ChatMessageRecord[]> {
    const docs = await ChatMessageModel.find({}).sort({ createdAt: -1 }).limit(limit).lean();
    return docs.map((d) => this.mapChat(d as Record<string, unknown>));
  }

  async deleteChatMessage(id: string): Promise<boolean> {
    if (!mongoose.isValidObjectId(id)) return false;
    const res = await ChatMessageModel.deleteOne({ _id: id });
    return (res.deletedCount || 0) > 0;
  }

  private mapSummary(doc: Record<string, unknown>): InningsSummaryRecord {
    return {
      id: String(doc._id),
      matchId: String(doc.matchId),
      innings: Number(doc.innings),
      battingTeam: String(doc.battingTeam),
      score: Number(doc.score),
      wickets: Number(doc.wickets),
      overs: Number(doc.overs),
      highlights: Array.isArray(doc.highlights) ? doc.highlights.map(String) : [],
      topScorer: String(doc.topScorer),
      bestBowling: String(doc.bestBowling),
      turningPoint: String(doc.turningPoint),
      source: doc.source === 'gemini' ? 'gemini' : 'computed',
      createdAt: String(doc.createdAt),
    };
  }

  async saveInningsSummary(summary: Omit<InningsSummaryRecord, 'id'>): Promise<InningsSummaryRecord> {
    const doc = await InningsSummaryModel.findOneAndUpdate(
      { matchId: summary.matchId, innings: summary.innings },
      { $set: summary },
      { upsert: true, new: true }
    ).lean();
    return this.mapSummary(doc as Record<string, unknown>);
  }

  async getInningsSummaries(matchId: string): Promise<InningsSummaryRecord[]> {
    const docs = await InningsSummaryModel.find({ matchId }).sort({ innings: 1 }).lean();
    return docs.map((d) => this.mapSummary(d as Record<string, unknown>));
  }

  async clearMatchSummaries(matchId: string): Promise<void> {
    await InningsSummaryModel.deleteMany({ matchId });
  }
}
