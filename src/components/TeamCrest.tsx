export function TeamCrest({
  short,
  color,
  size = 36,
}: {
  short: string;
  color: string;
  size?: number;
}) {
  return (
    <div
      style={{ width: size, height: size, borderColor: `${color}66`, backgroundColor: `${color}1f` }}
      className="flex shrink-0 items-center justify-center rounded-lg border font-display font-bold tracking-wider text-white select-none"
      aria-hidden="true"
    >
      <span style={{ fontSize: Math.max(11, Math.round(size * 0.36)) }}>{short.slice(0, 3)}</span>
    </div>
  );
}
