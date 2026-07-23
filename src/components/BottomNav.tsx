import { useNavigate, useLocation } from "react-router-dom";

export default function BottomNav({ onAdd }: { onAdd: () => void }) {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const cls = (p: string) =>
    `flex-1 flex flex-col items-center gap-1 text-[10px] font-semibold transition-colors ${
      pathname === p ? "text-[color:var(--accent)]" : "text-[color:var(--faint)]"
    }`;

  return (
    <nav className="fixed bottom-0 inset-x-0 max-w-md mx-auto flex items-center border-t border-[color:var(--line)] bg-[color:var(--card)] pt-2.5 pb-[calc(0.5rem_+_env(safe-area-inset-bottom))]">
      <button className={cls("/")} onClick={() => nav("/")}>
        <i className="ti ti-home text-[22px]" aria-hidden="true" />
        <span>홈</span>
      </button>
      <button className={cls("/calendar")} onClick={() => nav("/calendar")}>
        <i className="ti ti-calendar text-[22px]" aria-hidden="true" />
        <span>캘린더</span>
      </button>
      <div className="flex-1 flex justify-center">
        <button aria-label="빠른 기록" onClick={onAdd}
          className="w-[50px] h-[50px] rounded-[17px] bg-[color:var(--accent)] text-white flex items-center justify-center -mt-3.5 shadow-[0_12px_22px_-8px_var(--accent)] active:scale-95 transition-transform">
          <i className="ti ti-plus text-[25px]" aria-hidden="true" />
        </button>
      </div>
      <button className={cls("/category-summary")} onClick={() => nav("/category-summary")}>
        <i className="ti ti-chart-pie text-[22px]" aria-hidden="true" />
        <span>분석</span>
      </button>
      <button className={cls("/settings")} onClick={() => nav("/settings")}>
        <i className="ti ti-settings text-[22px]" aria-hidden="true" />
        <span>설정</span>
      </button>
    </nav>
  );
}
