import type { BallEvent } from '../types/cricket';

export function getBallDescriptor(ball: BallEvent): {
  label: string;
  kind: string;
  className: string;
} {
  if (ball.wicket) {
    return {
      label: 'W',
      kind: 'Wicket',
      className: 'bg-rose-500 text-white border-rose-400/60',
    };
  }
  if (ball.extraType === 'wide') {
    return {
      label: ball.runs > 1 ? `${ball.runs}WD` : 'WD',
      kind: 'Wide',
      className: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
    };
  }
  if (ball.extraType === 'noball') {
    return {
      label: ball.batterRuns > 0 ? `${ball.runs}NB` : 'NB',
      kind: 'No-ball',
      className: 'bg-orange-500/20 text-orange-300 border-orange-400/40',
    };
  }
  if (ball.batterRuns === 6) {
    return {
      label: '6',
      kind: 'Six',
      className: 'bg-[#10e87e] text-[#04130b] border-[#10e87e]',
    };
  }
  if (ball.batterRuns === 4) {
    return {
      label: '4',
      kind: 'Boundary',
      className: 'bg-[#22d3ee] text-[#04131c] border-[#22d3ee]',
    };
  }
  if (ball.runs === 0) {
    return {
      label: '0',
      kind: 'Dot',
      className: 'bg-[#131e30] text-slate-400 border-[#24344d]',
    };
  }
  if (ball.runs === 2 || ball.runs === 3) {
    return {
      label: String(ball.runs),
      kind: ball.runs === 2 ? 'Double' : 'Triple',
      className: 'bg-[#182942] text-sky-200 border-[#2d486e]',
    };
  }
  return {
    label: String(ball.runs),
    kind: 'Single',
    className: 'bg-[#132033] text-slate-100 border-[#243752]',
  };
}

export function BallBadge({ ball, size = 'md' }: { ball: BallEvent; size?: 'sm' | 'md' }) {
  const { label, kind, className } = getBallDescriptor(ball);
  const dims =
    size === 'sm'
      ? 'min-w-[28px] h-7 px-1.5 text-[11px]'
      : 'min-w-[34px] h-8 px-2 text-xs';
  return (
    <span
      title={`${kind}: ${ball.runs} run${ball.runs === 1 ? '' : 's'}`}
      className={`inline-flex shrink-0 items-center justify-center rounded-md border font-mono font-bold tabular-nums ${dims} ${className}`}
    >
      {label}
    </span>
  );
}
