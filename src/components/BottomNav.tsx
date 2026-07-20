import { useNavigate, useLocation } from "react-router-dom";

export default function BottomNav({ onAdd }: { onAdd: () => void }) {
  const nav = useNavigate();
  const { pathname } = useLocation();
  const active = (p: string) => (pathname === p ? "text-[color:var(--accent)]" : "text-neutral-400");
  return (
    <nav className="fixed bottom-0 inset-x-0 max-w-md mx-auto flex items-center border-t border-neutral-200 bg-white py-2">
      <button className={`flex-1 flex flex-col items-center gap-0.5 ${active("/")}`} onClick={() => nav("/")}>
        <i className="ti ti-home text-xl" aria-hidden="true" />
        <span className="text-[11px]">홈</span>
      </button>
      <div className="flex-1 flex justify-center">
        <button aria-label="지출 입력" onClick={onAdd}
          className="w-12 h-12 rounded-full bg-[color:var(--accent)] text-white flex items-center justify-center -mt-7 border-4 border-white">
          <i className="ti ti-plus text-2xl" aria-hidden="true" />
        </button>
      </div>
      <button className={`flex-1 flex flex-col items-center gap-0.5 ${active("/history")}`} onClick={() => nav("/history")}>
        <i className="ti ti-list text-xl" aria-hidden="true" />
        <span className="text-[11px]">내역</span>
      </button>
    </nav>
  );
}
