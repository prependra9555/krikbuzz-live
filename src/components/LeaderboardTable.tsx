import type { LeaderboardEntry } from '../types/cricket';

export function LeaderboardTable({
  entries,
  currentUserId,
  scope,
  onScopeChange,
  compact = false,
}: {
  entries: LeaderboardEntry[];
  currentUserId?: string;
  scope?: 'match' | 'global';
  onScopeChange?: (s: 'match' | 'global') => void;
  compact?: boolean;
}) {
  return (
    <section className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-5">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-semibold text-white">Leaderboard</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {scope === 'global' ? 'All matches combined' : 'This match standings'} · Updates every over
          </p>
        </div>
        {onScopeChange && scope && (
          <div className="flex items-center gap-1 rounded-lg bg-[#080f1b] p-1 border border-[#1b2940]">
            <button
              onClick={() => onScopeChange('match')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                scope === 'match' ? 'bg-[#10e87e] text-[#04130b]' : 'text-slate-300 hover:text-white'
              }`}
            >
              Match
            </button>
            <button
              onClick={() => onScopeChange('global')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                scope === 'global' ? 'bg-[#10e87e] text-[#04130b]' : 'text-slate-300 hover:text-white'
              }`}
            >
              Global
            </button>
          </div>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="rounded-xl bg-[#080f1b] border border-[#1a2840] py-8 px-4 text-center text-sm text-slate-400">
          No scored predictions yet. Lock a pick before the next over begins to take the top spot.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#1e2d45] text-[11px] font-medium text-slate-400">
                <th className="py-2 pr-2">Rank</th>
                <th className="py-2 pr-2">Fan</th>
                <th className="py-2 px-2 text-right">Pts</th>
                {!compact && <th className="py-2 px-2 text-right">Exact</th>}
                <th className="py-2 pl-2 text-right">Acc</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#142033] text-sm tabular-nums">
              {entries.map((entry) => {
                const isMe = entry.userId === currentUserId;
                return (
                  <tr
                    key={entry.userId}
                    className={isMe ? 'bg-[#10e87e]/8' : 'hover:bg-[#101a2c] transition-colors'}
                  >
                    <td className="py-2.5 pr-2 font-mono text-xs text-slate-300">
                      #{entry.rank}
                    </td>
                    <td className="py-2.5 pr-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#162338] text-[11px] font-semibold text-[#22d3ee]"
                          aria-hidden="true"
                        >
                          {entry.username.slice(0, 1).toUpperCase()}
                        </span>
                        <span className={`truncate font-medium ${isMe ? 'text-[#10e87e]' : 'text-slate-100'}`}>
                          {entry.username}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono font-semibold text-white">
                      {entry.totalPoints}
                    </td>
                    {!compact && (
                      <td className="py-2.5 px-2 text-right font-mono text-xs text-slate-300">
                        {entry.correctPredictions}/{entry.totalPredictions}
                      </td>
                    )}
                    <td className="py-2.5 pl-2 text-right font-mono text-xs text-[#22d3ee]">
                      {entry.accuracy}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
