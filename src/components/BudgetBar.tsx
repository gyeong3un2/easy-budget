// 예산 진행바 + 속도 마커. status로 색이 바뀌고, pace(0~1)가 주어지면 세로 마커 표시.
export default function BudgetBar({
  spent,
  budget,
  status,
  pace,
}: {
  spent: number;
  budget: number;
  status: "ok" | "warn" | "over";
  pace?: number | null;
}) {
  const pct = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
  const color = status === "over" ? "var(--up)" : status === "warn" ? "#f59e0b" : "var(--accent)";
  return (
    <div className="relative h-3 rounded-full bg-[color:var(--line)]">
      <div className="h-3 rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: color }} />
      {pace != null && (
        <div
          className="absolute -top-1 w-0.5 h-5 rounded-sm bg-[color:var(--sub)]"
          style={{ left: `${Math.min(100, Math.round(pace * 100))}%` }}
          aria-label="오늘 적정선"
        />
      )}
    </div>
  );
}
