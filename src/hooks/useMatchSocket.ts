import { useEffect, useRef, useState } from 'react';
import type { BallEvent, ChatMessage, InningsSummary, LeaderboardEntry } from '../types/cricket';

export type SocketStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

interface UseMatchSocketOptions {
  matchId: string;
  initialSeq: number;
  enabled?: boolean;
  onBall: (ball: BallEvent) => void;
  onBallCommentary?: (seq: number, commentary: string) => void;
  onChat?: (msg: ChatMessage) => void;
  onLeaderboard?: (leaderboard: LeaderboardEntry[], innings: number, over: number, actualRuns: number) => void;
  onInningsSummary?: (summary: InningsSummary) => void;
  onRefreshRequired?: () => void;
}

export function useMatchSocket(opts: UseMatchSocketOptions) {
  const [status, setStatus] = useState<SocketStatus>('connecting');
  const [lastSeq, setLastSeq] = useState<number>(opts.initialSeq);
  const lastSeqRef = useRef<number>(opts.initialSeq);
  const seenSeqsRef = useRef<Set<number>>(new Set());
  const callbacksRef = useRef(opts);
  callbacksRef.current = opts;

  useEffect(() => {
    if (opts.initialSeq > lastSeqRef.current) {
      lastSeqRef.current = opts.initialSeq;
      setLastSeq(opts.initialSeq);
    }
  }, [opts.initialSeq]);

  useEffect(() => {
    if (opts.enabled === false) {
      setStatus('disconnected');
      return;
    }

    let closedByCleanup = false;
    let ws: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    // Reset dedup tracking when switching matches
    seenSeqsRef.current = new Set();
    lastSeqRef.current = opts.initialSeq;

    const connect = () => {
      if (closedByCleanup) return;
      setStatus(attempt === 0 ? 'connecting' : 'reconnecting');

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const since = lastSeqRef.current;
      const url = `${proto}//${window.location.host}/ws?matchId=${encodeURIComponent(opts.matchId)}&since=${since}`;

      try {
        ws = new WebSocket(url);
      } catch {
        scheduleReconnect();
        return;
      }

      ws.onopen = () => {
        attempt = 0;
        setStatus('connected');
      };

      ws.onmessage = (event) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = data.type;
        if (type === 'ball') {
          const ball = data as unknown as BallEvent;
          if (seenSeqsRef.current.has(ball.seq)) return;
          seenSeqsRef.current.add(ball.seq);
          if (ball.seq > lastSeqRef.current) {
            lastSeqRef.current = ball.seq;
            setLastSeq(ball.seq);
          }
          callbacksRef.current.onBall(ball);
        } else if (type === 'ball_commentary') {
          callbacksRef.current.onBallCommentary?.(Number(data.seq), String(data.commentary));
        } else if (type === 'chat' && data.message) {
          callbacksRef.current.onChat?.(data.message as ChatMessage);
        } else if (type === 'leaderboard' && Array.isArray(data.leaderboard)) {
          callbacksRef.current.onLeaderboard?.(
            data.leaderboard as LeaderboardEntry[],
            Number(data.innings || 1),
            Number(data.over || 0),
            Number(data.actualRuns || 0)
          );
        } else if (type === 'innings_summary' && data.summary) {
          callbacksRef.current.onInningsSummary?.(data.summary as InningsSummary);
        } else if (type === 'innings_change' || type === 'match_reset' || type === 'match') {
          if (type === 'match_reset') {
            seenSeqsRef.current.clear();
          }
          callbacksRef.current.onRefreshRequired?.();
        }
      };

      ws.onerror = () => {
        // close event handles reconnect
      };

      ws.onclose = () => {
        if (closedByCleanup) return;
        setStatus('reconnecting');
        scheduleReconnect();
      };
    };

    const scheduleReconnect = () => {
      if (closedByCleanup) return;
      attempt += 1;
      const delay = Math.min(8000, 600 * Math.pow(1.6, Math.min(attempt, 6)));
      retryTimer = setTimeout(connect, delay);
    };

    connect();

    return () => {
      closedByCleanup = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
    };
  }, [opts.matchId, opts.enabled]);

  return { status, lastSeq };
}
