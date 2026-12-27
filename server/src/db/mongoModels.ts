import mongoose, { Schema } from 'mongoose';

const UserSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['fan', 'admin'], default: 'fan', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const MatchSchema = new Schema(
  {
    matchId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    series: { type: String, required: true },
    venue: { type: String, required: true },
    format: { type: String, required: true },
    teamA: { type: String, required: true },
    teamB: { type: String, required: true },
    teamAShort: { type: String, required: true },
    teamBShort: { type: String, required: true },
    teamAColor: { type: String, required: true },
    teamBColor: { type: String, required: true },
    status: { type: String, enum: ['live', 'upcoming', 'completed'], required: true, index: true },
    innings: { type: Number, default: 1 },
    maxOvers: { type: Number, default: 20 },
    score: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    overs: { type: Number, default: 0 },
    legalBalls: { type: Number, default: 0 },
    target: { type: Number, default: null },
    firstInningsScore: { type: Number, default: null },
    firstInningsWickets: { type: Number, default: null },
    firstInningsOvers: { type: Number, default: null },
    resultText: { type: String, default: null },
    tossText: { type: String, required: true },
    startTime: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const BallSchema = new Schema({
  matchId: { type: String, required: true },
  seq: { type: Number, required: true },
  innings: { type: Number, required: true },
  over: { type: Number, required: true },
  ball: { type: Number, required: true },
  runs: { type: Number, required: true },
  batterRuns: { type: Number, required: true },
  extras: { type: Number, required: true, default: 0 },
  extraType: { type: String, enum: ['none', 'wide', 'noball'], default: 'none' },
  isLegal: { type: Boolean, required: true },
  wicket: { type: Boolean, default: false },
  wicketKind: { type: String, default: null },
  dismissedBatsman: { type: String, default: null },
  batsman: { type: String, required: true },
  nonStriker: { type: String, required: true },
  bowler: { type: String, required: true },
  commentary: { type: String, required: true },
  aiCommentary: { type: Boolean, default: false },
  timestamp: { type: String, required: true },
});
BallSchema.index({ matchId: 1, seq: 1 }, { unique: true });
BallSchema.index({ matchId: 1, innings: 1, over: 1 });

const PredictionSchema = new Schema(
  {
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    matchId: { type: String, required: true },
    innings: { type: Number, required: true },
    over: { type: Number, required: true },
    bucket: { type: String, enum: ['0-5', '6-10', '11+'], required: true },
    actualRuns: { type: Number, default: null },
    points: { type: Number, default: 0 },
    status: { type: String, enum: ['pending', 'scored'], default: 'pending' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
PredictionSchema.index({ userId: 1, matchId: 1, innings: 1, over: 1 }, { unique: true });
PredictionSchema.index({ matchId: 1, status: 1 });

const ChatMessageSchema = new Schema(
  {
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    userRole: { type: String, enum: ['fan', 'admin'], default: 'fan' },
    matchId: { type: String, required: true },
    text: { type: String, required: true, maxlength: 500 },
    moderationStatus: { type: String, enum: ['approved', 'blocked'], required: true },
    moderationReason: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
ChatMessageSchema.index({ matchId: 1, moderationStatus: 1, createdAt: -1 });

const InningsSummarySchema = new Schema({
  matchId: { type: String, required: true },
  innings: { type: Number, required: true },
  battingTeam: { type: String, required: true },
  score: { type: Number, required: true },
  wickets: { type: Number, required: true },
  overs: { type: Number, required: true },
  highlights: { type: [String], default: [] },
  topScorer: { type: String, required: true },
  bestBowling: { type: String, required: true },
  turningPoint: { type: String, required: true },
  source: { type: String, enum: ['gemini', 'computed'], default: 'computed' },
  createdAt: { type: String, required: true },
});
InningsSummarySchema.index({ matchId: 1, innings: 1 }, { unique: true });

export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
export const MatchModel = mongoose.models.Match || mongoose.model('Match', MatchSchema);
export const BallModel = mongoose.models.Ball || mongoose.model('Ball', BallSchema);
export const PredictionModel = mongoose.models.Prediction || mongoose.model('Prediction', PredictionSchema);
export const ChatMessageModel = mongoose.models.ChatMessage || mongoose.model('ChatMessage', ChatMessageSchema);
export const InningsSummaryModel =
  mongoose.models.InningsSummary || mongoose.model('InningsSummary', InningsSummarySchema);
