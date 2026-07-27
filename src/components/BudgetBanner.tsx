// 주의/초과 배너. status가 ok면 아무것도 렌더하지 않음.
export default function BudgetBanner({
  status,
  overBy,
  pct,
  projectedOver = false,
}: {
  status: "ok" | "warn" | "over";
  overBy: number; // 초과액(원), over일 때만 사용
  pct: number;    // 사용률(%)
  projectedOver?: boolean; // warn일 때, 이 속도면 초과 예상인지
}) {
  if (status === "ok") return null;
  const over = status === "over";
  const warnText = projectedOver ? "이 속도면 예산을 초과해요" : `이번 달 예산의 ${pct}%를 썼어요`;
  return (
    <div
      className="flex items-center gap-2 rounded-[14px] px-3.5 py-3 anim-enter"
      style={{ background: over ? "#fdecee" : "#fef1dc" }}
    >
      <i className="ti ti-alert-triangle text-lg shrink-0" style={{ color: over ? "var(--up)" : "#b06f00" }} aria-hidden="true" />
      <span className="text-[13px] font-semibold" style={{ color: over ? "#c0303b" : "#b06f00" }}>
        {over ? `예산을 ${overBy.toLocaleString()}원 넘었어요` : warnText}
      </span>
    </div>
  );
}
