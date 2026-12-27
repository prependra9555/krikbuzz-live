import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  BallRecord,
  ChatMessageRecord,
  DatabaseAdapter,
  DeliveryExtraType,
  InningsSummaryRecord,
  LeaderboardEntry,
  MatchRecord,
  MatchStatus,
  ModerationStatus,
  PredictionBucket,
  PredictionRecord,
  PredictionStatus,
  PublicUser,
  UserRecord,
  UserRole,
} from './types.ts';

function genId(): string {
  return crypto.randomUUID();
}

export class SqliteStore implements DatabaseAdapter {
  readonly driver = 'sqlite' as const;
  private db: DatabaseSync | null = null;
  private readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = path.resolve(filePath);
  }

  private conn(): DatabaseSync {
    if (!this.db) {
      throw new Error('SQLite database is not initialized');
    }
    return this.db;
  }

  async init(): Promise<void> {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    this.db = new DatabaseSync(this.filePath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA busy_timeout = 5000;');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('fan', 'admin')),
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS matches (
        match_id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        series TEXT NOT NULL,
        venue TEXT NOT NULL,
        format TEXT NOT NULL,
        team_a TEXT NOT NULL,
        team_b TEXT NOT NULL,
        team_a_short TEXT NOT NULL,
        team_b_short TEXT NOT NULL,
        team_a_color TEXT NOT NULL,
        team_b_color TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('live', 'upcoming', 'completed')),
        innings INTEGER NOT NULL DEFAULT 1,
        max_overs INTEGER NOT NULL DEFAULT 20,
        score INTEGER NOT NULL DEFAULT 0,
        wickets INTEGER NOT NULL DEFAULT 0,
        overs REAL NOT NULL DEFAULT 0,
        legal_balls INTEGER NOT NULL DEFAULT 0,
        target INTEGER,
        first_innings_score INTEGER,
        first_innings_wickets INTEGER,
        first_innings_overs REAL,
        result_text TEXT,
        toss_text TEXT NOT NULL,
        start_time TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS balls (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL,
        seq INTEGER NOT NULL,
        innings INTEGER NOT NULL,
        over_num INTEGER NOT NULL,
        ball_num INTEGER NOT NULL,
        runs INTEGER NOT NULL,
        batter_runs INTEGER NOT NULL,
        extras INTEGER NOT NULL,
        extra_type TEXT NOT NULL,
        is_legal INTEGER NOT NULL,
        wicket INTEGER NOT NULL,
        wicket_kind TEXT,
        dismissed_batsman TEXT,
        batsman TEXT NOT NULL,
        non_striker TEXT NOT NULL,
        bowler TEXT NOT NULL,
        commentary TEXT NOT NULL,
        ai_commentary INTEGER NOT NULL DEFAULT 0,
        timestamp TEXT NOT NULL,
        UNIQUE(match_id, seq)
      );

      CREATE INDEX IF NOT EXISTS idx_balls_match_seq ON balls(match_id, seq);
      CREATE INDEX IF NOT EXISTS idx_balls_match_innings_over ON balls(match_id, innings, over_num);

      CREATE TABLE IF NOT EXISTS predictions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        user_name TEXT NOT NULL,
        match_id TEXT NOT NULL,
        innings INTEGER NOT NULL,
        over_num INTEGER NOT NULL,
        bucket TEXT NOT NULL CHECK(bucket IN ('0-5', '6-10', '11+')),
        actual_runs INTEGER,
        points INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL CHECK(status IN ('pending', 'scored')),
        created_at TEXT NOT NULL,
        UNIQUE(user_id, match_id, innings, over_num)
      );

      CREATE INDEX IF NOT EXISTS idx_predictions_match ON predictions(match_id, status);
      CREATE INDEX IF NOT EXISTS idx_predictions_user ON predictions(user_id, created_at);

      CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        user_name TEXT NOT NULL,
        user_role TEXT NOT NULL,
        match_id TEXT NOT NULL,
        text TEXT NOT NULL,
        moderation_status TEXT NOT NULL CHECK(moderation_status IN ('approved', 'blocked')),
        moderation_reason TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_chat_match_created ON chat_messages(match_id, moderation_status, created_at);

      CREATE TABLE IF NOT EXISTS innings_summaries (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL,
        innings INTEGER NOT NULL,
        batting_team TEXT NOT NULL,
        score INTEGER NOT NULL,
        wickets INTEGER NOT NULL,
        overs REAL NOT NULL,
        highlights_json TEXT NOT NULL,
        top_scorer TEXT NOT NULL,
        best_bowling TEXT NOT NULL,
        turning_point TEXT NOT NULL,
        source TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(match_id, innings)
      );
    `);
  }

  async close(): Promise<void> {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }

  private mapUser(row: Record<string, unknown>): UserRecord {
    return {
      id: String(row.id),
      name: String(row.name),
      email: String(row.email),
      passwordHash: String(row.password_hash),
      role: String(row.role) as UserRole,
      createdAt: String(row.created_at),
    };
  }

  async createUser(input: { name: string; email: string; passwordHash: string; role: UserRole }): Promise<UserRecord> {
    const id = genId();
    const createdAt = new Date().toISOString();
    const email = input.email.toLowerCase();
    try {
      this.conn()
        .prepare(
          'INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(id, input.name, email, input.passwordHash, input.role, createdAt);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE')) {
        const dup = new Error('An account with this email already exists') as Error & { code?: string };
        dup.code = 'DUPLICATE_KEY';
        throw dup;
      }
      throw err;
    }
    return { id, name: input.name, email, passwordHash: input.passwordHash, role: input.role, createdAt };
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const row = this.conn()
      .prepare('SELECT * FROM users WHERE email = ? LIMIT 1')
      .get(email.toLowerCase()) as Record<string, unknown> | undefined;
    return row ? this.mapUser(row) : null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const row = this.conn()
      .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.mapUser(row) : null;
  }

  async countUsers(): Promise<number> {
    const row = this.conn().prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
    return Number(row.cnt);
  }

  async countAdmins(): Promise<number> {
    const row = this.conn()
      .prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'")
      .get() as { cnt: number };
    return Number(row.cnt);
  }

  async listUsers(limit = 50): Promise<PublicUser[]> {
    const rows = this.conn()
      .prepare('SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      email: String(r.email),
      role: String(r.role) as UserRole,
      createdAt: String(r.created_at),
    }));
  }

  private mapMatch(row: Record<string, unknown>): MatchRecord {
    return {
      matchId: String(row.match_id),
      title: String(row.title),
      series: String(row.series),
      venue: String(row.venue),
      format: String(row.format),
      teamA: String(row.team_a),
      teamB: String(row.team_b),
      teamAShort: String(row.team_a_short),
      teamBShort: String(row.team_b_short),
      teamAColor: String(row.team_a_color),
      teamBColor: String(row.team_b_color),
      status: String(row.status) as MatchStatus,
      innings: Number(row.innings),
      maxOvers: Number(row.max_overs),
      score: Number(row.score),
      wickets: Number(row.wickets),
      overs: Number(row.overs),
      legalBalls: Number(row.legal_balls),
      target: row.target == null ? null : Number(row.target),
      firstInningsScore: row.first_innings_score == null ? null : Number(row.first_innings_score),
      firstInningsWickets: row.first_innings_wickets == null ? null : Number(row.first_innings_wickets),
      firstInningsOvers: row.first_innings_overs == null ? null : Number(row.first_innings_overs),
      resultText: row.result_text == null ? null : String(row.result_text),
      tossText: String(row.toss_text),
      startTime: String(row.start_time),
      createdAt: String(row.created_at),
    };
  }

  async upsertMatch(match: MatchRecord): Promise<MatchRecord> {
    this.conn()
      .prepare(`
        INSERT INTO matches (
          match_id, title, series, venue, format, team_a, team_b, team_a_short, team_b_short,
          team_a_color, team_b_color, status, innings, max_overs, score, wickets, overs,
          legal_balls, target, first_innings_score, first_innings_wickets, first_innings_overs,
          result_text, toss_text, start_time, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(match_id) DO UPDATE SET
          title = excluded.title,
          series = excluded.series,
          venue = excluded.venue,
          format = excluded.format,
          team_a = excluded.team_a,
          team_b = excluded.team_b,
          team_a_short = excluded.team_a_short,
          team_b_short = excluded.team_b_short,
          team_a_color = excluded.team_a_color,
          team_b_color = excluded.team_b_color,
          status = excluded.status,
          innings = excluded.innings,
          max_overs = excluded.max_overs,
          score = excluded.score,
          wickets = excluded.wickets,
          overs = excluded.overs,
          legal_balls = excluded.legal_balls,
          target = excluded.target,
          first_innings_score = excluded.first_innings_score,
          first_innings_wickets = excluded.first_innings_wickets,
          first_innings_overs = excluded.first_innings_overs,
          result_text = excluded.result_text,
          toss_text = excluded.toss_text,
          start_time = excluded.start_time
      `)
      .run(
        match.matchId,
        match.title,
        match.series,
        match.venue,
        match.format,
        match.teamA,
        match.teamB,
        match.teamAShort,
        match.teamBShort,
        match.teamAColor,
        match.teamBColor,
        match.status,
        match.innings,
        match.maxOvers,
        match.score,
        match.wickets,
        match.overs,
        match.legalBalls,
        match.target,
        match.firstInningsScore,
        match.firstInningsWickets,
        match.firstInningsOvers,
        match.resultText,
        match.tossText,
        match.startTime,
        match.createdAt
      );
    return match;
  }

  async findMatchById(matchId: string): Promise<MatchRecord | null> {
    const row = this.conn()
      .prepare('SELECT * FROM matches WHERE match_id = ? LIMIT 1')
      .get(matchId) as Record<string, unknown> | undefined;
    return row ? this.mapMatch(row) : null;
  }

  async listMatches(): Promise<MatchRecord[]> {
    const rows = this.conn()
      .prepare(`
        SELECT * FROM matches
        ORDER BY CASE status WHEN 'live' THEN 0 WHEN 'upcoming' THEN 1 ELSE 2 END, created_at DESC
      `)
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapMatch(r));
  }

  async updateMatchState(matchId: string, patch: Partial<MatchRecord>): Promise<MatchRecord | null> {
    const existing = await this.findMatchById(matchId);
    if (!existing) return null;
    const merged: MatchRecord = { ...existing, ...patch, matchId: existing.matchId };
    return this.upsertMatch(merged);
  }

  private mapBall(row: Record<string, unknown>): BallRecord {
    return {
      id: String(row.id),
      matchId: String(row.match_id),
      seq: Number(row.seq),
      innings: Number(row.innings),
      over: Number(row.over_num),
      ball: Number(row.ball_num),
      runs: Number(row.runs),
      batterRuns: Number(row.batter_runs),
      extras: Number(row.extras),
      extraType: String(row.extra_type) as DeliveryExtraType,
      isLegal: Number(row.is_legal) === 1,
      wicket: Number(row.wicket) === 1,
      wicketKind: row.wicket_kind == null ? null : String(row.wicket_kind),
      dismissedBatsman: row.dismissed_batsman == null ? null : String(row.dismissed_batsman),
      batsman: String(row.batsman),
      nonStriker: String(row.non_striker),
      bowler: String(row.bowler),
      commentary: String(row.commentary),
      aiCommentary: Number(row.ai_commentary) === 1,
      timestamp: String(row.timestamp),
    };
  }

  async insertBall(ball: Omit<BallRecord, 'id'>): Promise<BallRecord> {
    const id = genId();
    this.conn()
      .prepare(`
        INSERT INTO balls (
          id, match_id, seq, innings, over_num, ball_num, runs, batter_runs, extras, extra_type,
          is_legal, wicket, wicket_kind, dismissed_batsman, batsman, non_striker, bowler,
          commentary, ai_commentary, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        ball.matchId,
        ball.seq,
        ball.innings,
        ball.over,
        ball.ball,
        ball.runs,
        ball.batterRuns,
        ball.extras,
        ball.extraType,
        ball.isLegal ? 1 : 0,
        ball.wicket ? 1 : 0,
        ball.wicketKind,
        ball.dismissedBatsman,
        ball.batsman,
        ball.nonStriker,
        ball.bowler,
        ball.commentary,
        ball.aiCommentary ? 1 : 0,
        ball.timestamp
      );
    return { id, ...ball };
  }

  async updateBallCommentary(
    matchId: string,
    seq: number,
    commentary: string,
    aiCommentary: boolean
  ): Promise<BallRecord | null> {
    this.conn()
      .prepare('UPDATE balls SET commentary = ?, ai_commentary = ? WHERE match_id = ? AND seq = ?')
      .run(commentary, aiCommentary ? 1 : 0, matchId, seq);
    const row = this.conn()
      .prepare('SELECT * FROM balls WHERE match_id = ? AND seq = ? LIMIT 1')
      .get(matchId, seq) as Record<string, unknown> | undefined;
    return row ? this.mapBall(row) : null;
  }

  async getBallsSince(matchId: string, since: number, limit = 500): Promise<BallRecord[]> {
    const safeLimit = Math.min(Math.max(1, limit), 1000);
    const rows = this.conn()
      .prepare('SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC LIMIT ?')
      .all(matchId, since, safeLimit) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapBall(r));
  }

  async getAllBalls(matchId: string): Promise<BallRecord[]> {
    const rows = this.conn()
      .prepare('SELECT * FROM balls WHERE match_id = ? ORDER BY seq ASC')
      .all(matchId) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapBall(r));
  }

  async getLatestBall(matchId: string): Promise<BallRecord | null> {
    const row = this.conn()
      .prepare('SELECT * FROM balls WHERE match_id = ? ORDER BY seq DESC LIMIT 1')
      .get(matchId) as Record<string, unknown> | undefined;
    return row ? this.mapBall(row) : null;
  }

  async getLastSeq(matchId: string): Promise<number> {
    const row = this.conn()
      .prepare('SELECT COALESCE(MAX(seq), 0) AS max_seq FROM balls WHERE match_id = ?')
      .get(matchId) as { max_seq: number };
    return Number(row.max_seq || 0);
  }

  async clearMatchBalls(matchId: string): Promise<void> {
    this.conn().prepare('DELETE FROM balls WHERE match_id = ?').run(matchId);
  }

  private mapPrediction(row: Record<string, unknown>): PredictionRecord {
    return {
      id: String(row.id),
      userId: String(row.user_id),
      userName: String(row.user_name),
      matchId: String(row.match_id),
      innings: Number(row.innings),
      over: Number(row.over_num),
      bucket: String(row.bucket) as PredictionBucket,
      actualRuns: row.actual_runs == null ? null : Number(row.actual_runs),
      points: Number(row.points),
      status: String(row.status) as PredictionStatus,
      createdAt: String(row.created_at),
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
    const id = genId();
    const createdAt = new Date().toISOString();
    try {
      this.conn()
        .prepare(`
          INSERT INTO predictions (
            id, user_id, user_name, match_id, innings, over_num, bucket, actual_runs, points, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 0, 'pending', ?)
        `)
        .run(id, input.userId, input.userName, input.matchId, input.innings, input.over, input.bucket, createdAt);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE')) {
        const dup = new Error('You have already submitted a prediction for this over') as Error & { code?: string };
        dup.code = 'DUPLICATE_KEY';
        throw dup;
      }
      throw err;
    }
    return {
      id,
      userId: input.userId,
      userName: input.userName,
      matchId: input.matchId,
      innings: input.innings,
      over: input.over,
      bucket: input.bucket,
      actualRuns: null,
      points: 0,
      status: 'pending',
      createdAt,
    };
  }

  async findPrediction(
    userId: string,
    matchId: string,
    innings: number,
    over: number
  ): Promise<PredictionRecord | null> {
    const row = this.conn()
      .prepare(
        'SELECT * FROM predictions WHERE user_id = ? AND match_id = ? AND innings = ? AND over_num = ? LIMIT 1'
      )
      .get(userId, matchId, innings, over) as Record<string, unknown> | undefined;
    return row ? this.mapPrediction(row) : null;
  }

  async getUserPredictions(userId: string, matchId?: string): Promise<PredictionRecord[]> {
    const rows = matchId
      ? (this.conn()
          .prepare('SELECT * FROM predictions WHERE user_id = ? AND match_id = ? ORDER BY created_at DESC LIMIT 100')
          .all(userId, matchId) as Array<Record<string, unknown>>)
      : (this.conn()
          .prepare('SELECT * FROM predictions WHERE user_id = ? ORDER BY created_at DESC LIMIT 100')
          .all(userId) as Array<Record<string, unknown>>);
    return rows.map((r) => this.mapPrediction(r));
  }

  async getPendingPredictionsForOver(
    matchId: string,
    innings: number,
    over: number
  ): Promise<PredictionRecord[]> {
    const rows = this.conn()
      .prepare(
        "SELECT * FROM predictions WHERE match_id = ? AND innings = ? AND over_num = ? AND status = 'pending'"
      )
      .all(matchId, innings, over) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapPrediction(r));
  }

  async scorePrediction(id: string, actualRuns: number, points: number): Promise<void> {
    this.conn()
      .prepare("UPDATE predictions SET actual_runs = ?, points = ?, status = 'scored' WHERE id = ?")
      .run(actualRuns, points, id);
  }

  async getLeaderboard(matchId?: string, limit = 50): Promise<LeaderboardEntry[]> {
    const rows = matchId
      ? (this.conn()
          .prepare(`
            SELECT
              p.user_id,
              COALESCE(u.name, p.user_name) AS username,
              SUM(p.points) AS total_points,
              SUM(CASE WHEN p.points = 10 THEN 1 ELSE 0 END) AS correct_predictions,
              COUNT(p.id) AS total_predictions
            FROM predictions p
            LEFT JOIN users u ON u.id = p.user_id
            WHERE p.match_id = ? AND p.status = 'scored'
            GROUP BY p.user_id, username
            ORDER BY total_points DESC, correct_predictions DESC, total_predictions ASC
            LIMIT ?
          `)
          .all(matchId, limit) as Array<Record<string, unknown>>)
      : (this.conn()
          .prepare(`
            SELECT
              p.user_id,
              COALESCE(u.name, p.user_name) AS username,
              SUM(p.points) AS total_points,
              SUM(CASE WHEN p.points = 10 THEN 1 ELSE 0 END) AS correct_predictions,
              COUNT(p.id) AS total_predictions
            FROM predictions p
            LEFT JOIN users u ON u.id = p.user_id
            WHERE p.status = 'scored'
            GROUP BY p.user_id, username
            ORDER BY total_points DESC, correct_predictions DESC, total_predictions ASC
            LIMIT ?
          `)
          .all(limit) as Array<Record<string, unknown>>);

    return rows.map((r, idx) => {
      const total = Number(r.total_predictions || 0);
      const correct = Number(r.correct_predictions || 0);
      return {
        rank: idx + 1,
        userId: String(r.user_id),
        username: String(r.username),
        totalPoints: Number(r.total_points || 0),
        correctPredictions: correct,
        totalPredictions: total,
        accuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
      };
    });
  }

  async clearMatchPredictions(matchId: string): Promise<void> {
    this.conn().prepare('DELETE FROM predictions WHERE match_id = ?').run(matchId);
  }

  private mapChat(row: Record<string, unknown>): ChatMessageRecord {
    return {
      id: String(row.id),
      userId: String(row.user_id),
      userName: String(row.user_name),
      userRole: String(row.user_role) as UserRole,
      matchId: String(row.match_id),
      text: String(row.text),
      moderationStatus: String(row.moderation_status) as ModerationStatus,
      moderationReason: row.moderation_reason == null ? null : String(row.moderation_reason),
      createdAt: String(row.created_at),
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
    const id = genId();
    const createdAt = new Date().toISOString();
    this.conn()
      .prepare(`
        INSERT INTO chat_messages (
          id, user_id, user_name, user_role, match_id, text, moderation_status, moderation_reason, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        input.userId,
        input.userName,
        input.userRole,
        input.matchId,
        input.text,
        input.moderationStatus,
        input.moderationReason,
        createdAt
      );
    return { id, ...input, createdAt };
  }

  async getApprovedChatMessages(matchId: string, limit = 80, before?: string): Promise<ChatMessageRecord[]> {
    const safeLimit = Math.min(Math.max(1, limit), 200);
    const rows = before
      ? (this.conn()
          .prepare(`
            SELECT * FROM chat_messages
            WHERE match_id = ? AND moderation_status = 'approved' AND created_at < ?
            ORDER BY created_at DESC LIMIT ?
          `)
          .all(matchId, before, safeLimit) as Array<Record<string, unknown>>)
      : (this.conn()
          .prepare(`
            SELECT * FROM chat_messages
            WHERE match_id = ? AND moderation_status = 'approved'
            ORDER BY created_at DESC LIMIT ?
          `)
          .all(matchId, safeLimit) as Array<Record<string, unknown>>);
    return rows.reverse().map((r) => this.mapChat(r));
  }

  async getRecentChatMessagesAdmin(limit = 100): Promise<ChatMessageRecord[]> {
    const rows = this.conn()
      .prepare('SELECT * FROM chat_messages ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapChat(r));
  }

  async deleteChatMessage(id: string): Promise<boolean> {
    const result = this.conn().prepare('DELETE FROM chat_messages WHERE id = ?').run(id);
    return Number(result.changes || 0) > 0;
  }

  private mapSummary(row: Record<string, unknown>): InningsSummaryRecord {
    let highlights: string[] = [];
    try {
      highlights = JSON.parse(String(row.highlights_json)) as string[];
    } catch {
      highlights = [];
    }
    return {
      id: String(row.id),
      matchId: String(row.match_id),
      innings: Number(row.innings),
      battingTeam: String(row.batting_team),
      score: Number(row.score),
      wickets: Number(row.wickets),
      overs: Number(row.overs),
      highlights,
      topScorer: String(row.top_scorer),
      bestBowling: String(row.best_bowling),
      turningPoint: String(row.turning_point),
      source: String(row.source) === 'gemini' ? 'gemini' : 'computed',
      createdAt: String(row.created_at),
    };
  }

  async saveInningsSummary(summary: Omit<InningsSummaryRecord, 'id'>): Promise<InningsSummaryRecord> {
    const id = genId();
    this.conn()
      .prepare(`
        INSERT INTO innings_summaries (
          id, match_id, innings, batting_team, score, wickets, overs,
          highlights_json, top_scorer, best_bowling, turning_point, source, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(match_id, innings) DO UPDATE SET
          batting_team = excluded.batting_team,
          score = excluded.score,
          wickets = excluded.wickets,
          overs = excluded.overs,
          highlights_json = excluded.highlights_json,
          top_scorer = excluded.top_scorer,
          best_bowling = excluded.best_bowling,
          turning_point = excluded.turning_point,
          source = excluded.source,
          created_at = excluded.created_at
      `)
      .run(
        id,
        summary.matchId,
        summary.innings,
        summary.battingTeam,
        summary.score,
        summary.wickets,
        summary.overs,
        JSON.stringify(summary.highlights),
        summary.topScorer,
        summary.bestBowling,
        summary.turningPoint,
        summary.source,
        summary.createdAt
      );
    return { id, ...summary };
  }

  async getInningsSummaries(matchId: string): Promise<InningsSummaryRecord[]> {
    const rows = this.conn()
      .prepare('SELECT * FROM innings_summaries WHERE match_id = ? ORDER BY innings ASC')
      .all(matchId) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapSummary(r));
  }

  async clearMatchSummaries(matchId: string): Promise<void> {
    this.conn().prepare('DELETE FROM innings_summaries WHERE match_id = ?').run(matchId);
  }
}
