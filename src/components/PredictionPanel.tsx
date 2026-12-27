import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, CheckCircle2, Clock } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { api, ApiError } from '../services/api';
import type { PredictionBucket, PredictionRecord } from '../types/cricket';

const BUCKETS: Array<{ value: PredictionBucket; title: string; hint: string }> = [
  { value: '0-5', title: '0–5 runs', hint: 'Tight over / wicket threat' },
  { value: '6-10', title: '6–10 runs', hint: 'Balanced scoring over' },
  { value: '11+', title: '11+ runs', hint: 'Big hitting over' },
];

export function PredictionPanel({
  matchId,
  targetInnings,
  targetOver,
  currentInnings,
  currentOverBallsCount,
  myPredictions,
  onSubmitted,
}: {
  matchId: string;
  targetInnings: number;
  targetOver: number;
  currentInnings: number;
  currentOverBallsCount: number;
  myPredictions: PredictionRecord[];
  onSubmitted: () => void;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const [selected, setSelected] = useState<PredictionBucket>('6-10');
  const [submitting, setSubmitting] = useState(false);

  const existingForTarget = myPredictions.find(
    (p) => p.innings === targetInnings && p.over === targetOver
  );
  const currentOverLocked = targetInnings === currentInnings && targetOver === Math.floor(currentOverBallsCount / 6) && currentOverBallsCount % 6 > 0;
  const isLocked = Boolean(existingForTarget) || currentOverLocked;

  const handleSubmit = async () => {
    if (!user) return;
    setSubmitting(true);
    try {
      await api.submitPrediction(matchId, {
        innings: targetInnings,
        over: targetOver,
        bucket: selected,
      });
      toast.push(`Locked prediction (${selected}) for Innings ${targetInnings}, Over ${targetOver + 1}.`, 'success');
      onSubmitted();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to submit prediction.';
      toast.push(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-5 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">Over Prediction</h2>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            Innings {targetInnings} · Over {targetOver + 1} · Exact 10 pts · Adjacent 3 pts
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#22d3ee] whitespace-nowrap shrink-0">
          {existingForTarget ? (
            <>
              <Lock className="h-3.5 w-3.5 text-[#10e87e]" />
              <span className="text-[#10e87e]">Locked</span>
            </>
          ) : (
            <>
              <Clock className="h-3.5 w-3.5" />
              <span>Open</span>
            </>
          )}
        </span>
      </div>

      {!user ? (
        <div className="rounded-xl border border-[#1e2d45] bg-[#080f1b] p-4 text-center space-y-3">
          <p className="text-sm text-slate-300">
            Sign in to predict runs for Over {targetOver + 1} and climb the live leaderboard.
          </p>
          <div className="flex items-center justify-center gap-3">
            <Link
              to="/login"
              className="rounded-lg bg-[#10e87e] px-4 py-2 text-xs font-semibold text-[#04130b] hover:bg-[#22f08c] transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/signup"
              className="rounded-lg border border-[#24344d] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#111c2e] transition-colors"
            >
              Sign Up
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {BUCKETS.map((b) => {
              const active = existingForTarget
                ? existingForTarget.bucket === b.value
                : selected === b.value;
              return (
                <button
                  key={b.value}
                  type="button"
                  disabled={isLocked || submitting}
                  onClick={() => setSelected(b.value)}
                  className={`rounded-xl border p-3 text-left transition-colors cursor-pointer disabled:cursor-not-allowed ${
                    active
                      ? 'border-[#10e87e] bg-[#10e87e]/12 text-white'
                      : 'border-[#1e2d45] bg-[#080f1b] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <p className="font-mono text-sm font-semibold tabular-nums">{b.title}</p>
                  <p className="text-[11px] text-slate-400 mt-1 leading-tight">{b.hint}</p>
                </button>
              );
            })}
          </div>

          {existingForTarget ? (
            <div className="flex items-center gap-2 rounded-xl bg-[#080f1b] px-3.5 py-2.5 text-xs text-slate-300 border border-[#1a2840]">
              <CheckCircle2 className="h-4 w-4 text-[#10e87e] shrink-0" />
              <span>
                Locked pick: <strong className="font-mono text-white">{existingForTarget.bucket} runs</strong> for Innings{' '}
                {existingForTarget.innings}, Over {existingForTarget.over + 1}. Scores automatically when the over ends.
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isLocked || submitting}
              className="w-full rounded-xl bg-[#10e87e] px-4 py-2.5 text-sm font-semibold text-[#04130b] hover:bg-[#22f08c] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting ? 'Locking prediction…' : `Lock Prediction (${selected}) for Over ${targetOver + 1}`}
            </button>
          )}
        </div>
      )}

      {user && myPredictions.length > 0 && (
        <div className="pt-2 border-t border-[#1a2840]">
          <h3 className="text-xs font-medium text-slate-400 mb-2.5">Your Recent Picks</h3>
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {myPredictions.slice(0, 8).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between text-xs py-1.5 border-b border-[#142033] last:border-b-0 tabular-nums"
              >
                <span className="text-slate-300">
                  Inn {p.innings} · Ov {p.over + 1} · <span className="font-mono text-white">{p.bucket}</span>
                </span>
                <span
                  className={
                    p.status === 'pending'
                      ? 'text-amber-300'
                      : p.points === 10
                      ? 'text-[#10e87e] font-semibold'
                      : p.points === 3
                      ? 'text-[#22d3ee] font-semibold'
                      : 'text-slate-500'
                  }
                >
                  {p.status === 'pending'
                    ? 'Pending'
                    : `${p.actualRuns} runs · +${p.points} pts`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
