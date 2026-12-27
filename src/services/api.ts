import type {
  AdminOverview,
  BallEvent,
  ChatMessage,
  LeaderboardEntry,
  MatchDetail,
  MatchSummary,
  PredictionBucket,
  PredictionRecord,
  User,
} from '../types/cricket';

let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'KrikbuzzLive',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (init.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (memoryToken) {
    headers['Authorization'] = `Bearer ${memoryToken}`;
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    throw new ApiError(
      res.status,
      (data as { error?: string })?.error || `Request failed (${res.status})`,
      (data as { code?: string })?.code || 'API_ERROR'
    );
  }
  return data as T;
}

export const api = {
  health: () => request<{ status: string }>('/api/health'),

  signup: (payload: { name: string; email: string; password: string }) =>
    request<{ token: string; user: User }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  me: () =>
    request<{
      user: User;
      stats: {
        totalPoints: number;
        totalPredictions: number;
        scoredPredictions: number;
        correctPredictions: number;
        accuracy: number;
      };
      predictions: PredictionRecord[];
    }>('/api/auth/me'),

  forgotPassword: (email: string) =>
    request<{ message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  listMatches: () => request<{ matches: MatchSummary[] }>('/api/matches'),

  getMatch: (id: string) => request<MatchDetail>(`/api/matches/${encodeURIComponent(id)}`),

  getBalls: (id: string, since = 0, limit = 500) =>
    request<{ balls: BallEvent[] }>(`/api/matches/${encodeURIComponent(id)}/balls?since=${since}&limit=${limit}`),

  submitPrediction: (id: string, payload: { innings: number; over: number; bucket: PredictionBucket }) =>
    request<{ prediction: PredictionRecord }>(`/api/matches/${encodeURIComponent(id)}/predictions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMyPredictions: (id: string) =>
    request<{ predictions: PredictionRecord[] }>(`/api/matches/${encodeURIComponent(id)}/predictions/me`),

  getMatchLeaderboard: (id: string) =>
    request<{ matchId: string; leaderboard: LeaderboardEntry[]; currentUserRank: LeaderboardEntry | null }>(
      `/api/matches/${encodeURIComponent(id)}/leaderboard`
    ),

  getGlobalLeaderboard: () =>
    request<{ leaderboard: LeaderboardEntry[]; currentUserRank: LeaderboardEntry | null }>('/api/leaderboard'),

  getChatHistory: (id: string, limit = 80) =>
    request<{ messages: ChatMessage[] }>(`/api/matches/${encodeURIComponent(id)}/chat?limit=${limit}`),

  postChatMessage: (id: string, text: string) =>
    request<{ message: ChatMessage }>(`/api/matches/${encodeURIComponent(id)}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),

  askMatch: (id: string, question: string) =>
    request<{ answer: string; source: 'gemini' | 'database' }>(`/api/matches/${encodeURIComponent(id)}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),

  simulateMatch: (id: string, payload: { action?: string; intervalMs?: number } = { action: 'step' }) =>
    request<{ status: string; ball?: BallEvent | null; match?: MatchSummary; simulator: AdminOverview['simulator'] }>(
      `/api/matches/${encodeURIComponent(id)}/simulate`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  getAdminStatus: () => request<{ bootstrapRequired: boolean; hasAdmin: boolean }>('/api/admin/status'),

  bootstrapAdmin: (payload: { name: string; email: string; password: string }) =>
    request<{ token: string; user: User }>('/api/admin/bootstrap', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAdminOverview: () => request<AdminOverview>('/api/admin/overview'),

  deleteChatAdmin: (messageId: string) =>
    request<{ ok: boolean; id: string }>(`/api/admin/chat/${encodeURIComponent(messageId)}`, {
      method: 'DELETE',
    }),

  createMatchAdmin: (payload: {
    matchId: string;
    teamA: string;
    teamB: string;
    venue: string;
    series?: string;
    maxOvers?: number;
    status?: 'live' | 'upcoming' | 'completed';
  }) =>
    request<{ match: MatchSummary }>('/api/admin/matches', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
