import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { getDb } from '../db/index.ts';
import type { BallRecord } from '../db/types.ts';

interface ClientState {
  ws: WebSocket;
  matchId: string;
  replaying: boolean;
  lastSentSeq: number;
  buffer: Array<Record<string, unknown>>;
  alive: boolean;
}

export interface BallEventPayload {
  type: 'ball';
  seq: number;
  matchId: string;
  innings: number;
  over: number;
  ball: number;
  runs: number;
  batterRuns: number;
  wicket: boolean;
  wicketKind: string | null;
  dismissedBatsman: string | null;
  extras: number;
  extraType: string;
  isLegal: boolean;
  batsman: string;
  nonStriker: string;
  bowler: string;
  timestamp: string;
  commentary: string;
  aiCommentary: boolean;
}

export function formatBallEvent(b: BallRecord): BallEventPayload {
  return {
    type: 'ball',
    seq: b.seq,
    matchId: b.matchId,
    innings: b.innings,
    over: b.over,
    ball: b.ball,
    runs: b.runs,
    batterRuns: b.batterRuns,
    wicket: b.wicket,
    wicketKind: b.wicketKind,
    dismissedBatsman: b.dismissedBatsman,
    extras: b.extras,
    extraType: b.extraType,
    isLegal: b.isLegal,
    batsman: b.batsman,
    nonStriker: b.nonStriker,
    bowler: b.bowler,
    timestamp: b.timestamp,
    commentary: b.commentary,
    aiCommentary: b.aiCommentary,
  };
}

class MatchWebSocketHub {
  private wss: WebSocketServer | null = null;
  private clientsByMatch = new Map<string, Set<ClientState>>();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  attach(server: HttpServer): void {
    if (this.wss) return;
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req.url || '/ws');
    });

    this.heartbeatTimer = setInterval(() => {
      for (const clients of this.clientsByMatch.values()) {
        for (const client of clients) {
          if (!client.alive) {
            clients.delete(client);
            try {
              client.ws.terminate();
            } catch {
              // ignore
            }
            continue;
          }
          client.alive = false;
          try {
            if (client.ws.readyState === WebSocket.OPEN) {
              client.ws.ping();
            }
          } catch {
            clients.delete(client);
          }
        }
      }
    }, 25_000);
    if (this.heartbeatTimer.unref) this.heartbeatTimer.unref();

    console.log('[ws] WebSocket server attached at /ws');
  }

  private async handleConnection(ws: WebSocket, rawUrl: string): Promise<void> {
    let matchId = 'demo';
    let since = 0;
    try {
      const parsed = new URL(rawUrl, 'http://localhost');
      const m = (parsed.searchParams.get('matchId') || 'demo').trim();
      matchId = /^[a-zA-Z0-9_-]{1,64}$/.test(m) ? m : 'demo';
      const s = Number(parsed.searchParams.get('since') || 0);
      since = Number.isFinite(s) && s >= 0 ? Math.floor(s) : 0;
    } catch {
      matchId = 'demo';
      since = 0;
    }

    const state: ClientState = {
      ws,
      matchId,
      replaying: true,
      lastSentSeq: since,
      buffer: [],
      alive: true,
    };

    if (!this.clientsByMatch.has(matchId)) {
      this.clientsByMatch.set(matchId, new Set());
    }
    this.clientsByMatch.get(matchId)!.add(state);

    ws.on('pong', () => {
      state.alive = true;
    });

    ws.on('message', (data) => {
      state.alive = true;
      try {
        const msg = JSON.parse(String(data)) as { type?: string };
        if (msg.type === 'ping') {
          this.sendJson(ws, { type: 'pong', timestamp: new Date().toISOString() });
        }
      } catch {
        // ignore malformed client messages
      }
    });

    const cleanup = () => {
      const group = this.clientsByMatch.get(matchId);
      if (group) {
        group.delete(state);
        if (group.size === 0) this.clientsByMatch.delete(matchId);
      }
    };
    ws.on('close', cleanup);
    ws.on('error', cleanup);

    // Send missed historical balls strictly ordered BEFORE live buffered balls
    try {
      const db = getDb();
      const missedBalls = await db.getBallsSince(matchId, since, 1000);
      for (const b of missedBalls) {
        if (ws.readyState !== WebSocket.OPEN) break;
        if (b.seq > state.lastSentSeq) {
          this.sendJson(ws, formatBallEvent(b));
          state.lastSentSeq = b.seq;
        }
      }

      // Flush any live events buffered during replay, avoiding duplicate ball seqs
      for (const ev of state.buffer) {
        if (ws.readyState !== WebSocket.OPEN) break;
        if (ev.type === 'ball') {
          const seq = Number(ev.seq || 0);
          if (seq > state.lastSentSeq) {
            this.sendJson(ws, ev);
            state.lastSentSeq = seq;
          }
        } else {
          this.sendJson(ws, ev);
        }
      }
      state.buffer = [];
      state.replaying = false;

      if (ws.readyState === WebSocket.OPEN) {
        this.sendJson(ws, {
          type: 'connected',
          matchId,
          replayedThroughSeq: state.lastSentSeq,
          timestamp: new Date().toISOString(),
        });
      }
    } catch (err) {
      console.error('[ws] Replay failed:', err);
      state.replaying = false;
      state.buffer = [];
    }
  }

  private sendJson(ws: WebSocket, payload: object): void {
    try {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
      }
    } catch {
      // socket may have closed concurrently
    }
  }

  broadcastBall(matchId: string, ball: BallRecord): void {
    const payload = formatBallEvent(ball) as unknown as Record<string, unknown>;
    const clients = this.clientsByMatch.get(matchId);
    if (!clients) return;

    for (const client of clients) {
      if (client.ws.readyState !== WebSocket.OPEN) {
        clients.delete(client);
        continue;
      }
      if (client.replaying) {
        client.buffer.push(payload);
      } else if (ball.seq > client.lastSentSeq) {
        this.sendJson(client.ws, payload);
        client.lastSentSeq = ball.seq;
      }
    }
  }

  broadcastEvent(matchId: string, event: Record<string, unknown>): void {
    const clients = this.clientsByMatch.get(matchId);
    if (!clients) return;

    for (const client of clients) {
      if (client.ws.readyState !== WebSocket.OPEN) {
        clients.delete(client);
        continue;
      }
      if (client.replaying) {
        client.buffer.push(event);
      } else {
        this.sendJson(client.ws, event);
      }
    }
  }

  getConnectedCount(matchId?: string): number {
    if (matchId) {
      return this.clientsByMatch.get(matchId)?.size || 0;
    }
    let total = 0;
    for (const group of this.clientsByMatch.values()) {
      total += group.size;
    }
    return total;
  }

  close(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.wss) {
      this.wss.close();
      this.wss = null;
    }
    this.clientsByMatch.clear();
  }
}

export const wsHub = new MatchWebSocketHub();
