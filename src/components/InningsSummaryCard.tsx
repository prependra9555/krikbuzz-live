import type { InningsSummary } from '../types/cricket';

export function InningsSummaryCard({ summary }: { summary: InningsSummary }) {
  return (
    <article className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-5 space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-white">
            Innings {summary.innings} Summary · {summary.battingTeam}
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            {summary.source === 'gemini' ? 'AI summary grounded in match data' : 'Computed innings recap'}
          </p>
        </div>
        <p className="font-mono text-sm font-semibold text-[#10e87e] tabular-nums">
          {summary.score}/{summary.wickets} ({summary.overs} ov)
        </p>
      </div>

      <ul className="space-y-1.5 text-sm text-slate-200 list-disc pl-5">
        {summary.highlights.map((line, i) => (
          <li key={i} className="leading-snug">{line}</li>
        ))}
      </ul>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[#1a2840] text-xs">
        <div>
          <p className="text-slate-400">Top Scorer</p>
          <p className="text-white font-medium mt-0.5">{summary.topScorer}</p>
        </div>
        <div>
          <p className="text-slate-400">Best Bowling</p>
          <p className="text-white font-medium mt-0.5">{summary.bestBowling}</p>
        </div>
        <div>
          <p className="text-slate-400">Turning Point</p>
          <p className="text-white font-medium mt-0.5">{summary.turningPoint}</p>
        </div>
      </div>
    </article>
  );
}
