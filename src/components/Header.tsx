import { ReactNode } from "react";

// 모든 화면 상단에 쓰는 공통 상단바. 뒤로가기(onBack), 제목/좌측 슬롯(left), 우측 액션(right).
export default function Header({
  title,
  left,
  right,
  onBack,
}: {
  title?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  onBack?: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 bg-[color:var(--bg)]/90 backdrop-blur border-b border-[color:var(--line)] pt-[env(safe-area-inset-top)]">
      <div className="max-w-md mx-auto h-12 px-3 flex items-center gap-2">
        {onBack && (
          <button aria-label="뒤로" onClick={onBack} className="-ml-1 p-1">
            <i className="ti ti-arrow-left text-[color:var(--sub)] text-xl" aria-hidden="true" />
          </button>
        )}
        {left ?? <span className="text-[15px] font-medium">{title}</span>}
        <div className="ml-auto flex items-center gap-2">{right}</div>
      </div>
    </header>
  );
}
