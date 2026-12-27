export function MatchCentreSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-44 rounded-2xl bg-[#0c1422] border border-[#1e2d45]" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          <div className="h-64 rounded-2xl bg-[#0c1422] border border-[#1e2d45]" />
          <div className="h-80 rounded-2xl bg-[#0c1422] border border-[#1e2d45]" />
        </div>
        <div className="lg:col-span-4 space-y-6">
          <div className="h-72 rounded-2xl bg-[#0c1422] border border-[#1e2d45]" />
          <div className="h-72 rounded-2xl bg-[#0c1422] border border-[#1e2d45]" />
        </div>
      </div>
    </div>
  );
}

export function CardRowSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-14 rounded-xl bg-[#0f192a] border border-[#1b2940]" />
      ))}
    </div>
  );
}
