import { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import type { OverChartPoint } from '../types/cricket';

export function MatchCharts({
  data,
  teamAShort,
  teamBShort,
}: {
  data: OverChartPoint[];
  teamAShort: string;
  teamBShort: string;
}) {
  const [view, setView] = useState<'manhattan' | 'worm'>('manhattan');

  return (
    <section className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="text-base font-semibold text-white">Scoring Progression</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {view === 'manhattan' ? 'Runs scored per over' : 'Cumulative innings total'} · {teamAShort} vs {teamBShort}
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-lg bg-[#080f1b] p-1 border border-[#1b2940]">
          <button
            onClick={() => setView('manhattan')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              view === 'manhattan' ? 'bg-[#10e87e] text-[#04130b]' : 'text-slate-300 hover:text-white'
            }`}
          >
            Runs / Over
          </button>
          <button
            onClick={() => setView('worm')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              view === 'worm' ? 'bg-[#10e87e] text-[#04130b]' : 'text-slate-300 hover:text-white'
            }`}
          >
            Cumulative Worm
          </button>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="flex h-56 items-center justify-center text-sm text-slate-400">
          Waiting for completed overs to plot match momentum.
        </div>
      ) : (
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {view === 'manhattan' ? (
              <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#18253a" vertical={false} />
                <XAxis
                  dataKey="over"
                  stroke="#64748b"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `O${v}`}
                />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip
                  cursor={{ fill: 'rgba(34, 211, 238, 0.06)' }}
                  contentStyle={{
                    backgroundColor: '#080f1b',
                    borderColor: '#24344d',
                    borderRadius: 10,
                    fontSize: 12,
                    color: '#f1f5f9',
                  }}
                />
                <Bar dataKey="innings1Runs" name={`${teamAShort} runs`} fill="#10e87e" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar dataKey="innings2Runs" name={`${teamBShort} runs`} fill="#22d3ee" radius={[4, 4, 0, 0]} maxBarSize={24} />
              </BarChart>
            ) : (
              <LineChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#18253a" vertical={false} />
                <XAxis
                  dataKey="over"
                  stroke="#64748b"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `O${v}`}
                />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#080f1b',
                    borderColor: '#24344d',
                    borderRadius: 10,
                    fontSize: 12,
                    color: '#f1f5f9',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="innings1Total"
                  name={`${teamAShort} total`}
                  stroke="#10e87e"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#10e87e' }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="innings2Total"
                  name={`${teamBShort} total`}
                  stroke="#22d3ee"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#22d3ee' }}
                  connectNulls
                />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
