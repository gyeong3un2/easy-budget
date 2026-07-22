import { useNavigate, useLocation } from "react-router-dom";

export default function BottomNav({ onAdd }: { onAdd: () => void }) {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const cls = (p: string) =>
    `flex-1 flex flex-col items-center gap-0.5 ${pathname === p ? "text-[color:var(--accent)]" : "text-neutral-400"}`;

  return (
    <nav className="fixed bottom-0 inset-x-0 max-w-md mx-auto flex items-center border-t border-neutral-200 bg-white pt-2 pb-[calc(0.5rem_+_env(safe-area-inset-bottom))]">
      <button className={cls("/")} onClick={() => nav("/")}>
        <i className="ti ti-home text-xl" aria-hidden="true" />
        <span className="text-[11px]">홈</span>
      </button>
      <button className={cls("/calendar")} onClick={() => nav("/calendar")}>
        <i className="ti ti-calendar text-xl" aria-hidden="true" />
        <span className="text-[11px]">캘린더</span>
      </button>
      <div className="flex-1 flex justify-center">
        <button aria-label="지출 입력" onClick={onAdd}
          className="w-12 h-12 rounded-full bg-[color:var(--accent)] text-white flex items-center justify-center -mt-7 border-4 border-white">
          <i className="ti ti-plus text-2xl" aria-hidden="true" />
        </button>
      </div>
      <button className={cls("/category-summary")} onClick={() => nav("/category-summary")}>
        <i className="ti ti-chart-bar text-xl" aria-hidden="true" />
        <span className="text-[11px]">분석</span>
      </button>
      <button className={cls("/settings")} onClick={() => nav("/settings")}>
        <i className="ti ti-settings text-xl" aria-hidden="true" />
        <span className="text-[11px]">설정</span>
      </button>
    </nav>
  );
}
