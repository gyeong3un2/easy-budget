import { ReactNode, useRef, useState } from "react";
import { refreshData } from "../lib/api";

const THRESH = 70;

// 스크롤 최상단에서 아래로 당기면 새로고침. 콘텐츠는 안 옮기고(스티키 헤더 보호)
// 상단 인디케이터만 당김에 따라 나타나며 회전, 임계 넘겨 놓으면 refreshData().
export default function PullToRefresh({ children }: { children: ReactNode }) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef<number | null>(null);

  return (
    <div
      onTouchStart={(e) => { startY.current = window.scrollY <= 0 ? e.touches[0].clientY : null; }}
      onTouchMove={(e) => {
        if (startY.current == null || refreshing) return;
        const dy = e.touches[0].clientY - startY.current;
        setPull(dy > 0 ? Math.min(dy * 0.5, 90) : 0);
      }}
      onTouchEnd={() => {
        if (startY.current != null && pull >= THRESH) {
          setRefreshing(true);
          refreshData();
          setTimeout(() => setRefreshing(false), 700);
        }
        setPull(0);
        startY.current = null;
      }}
    >
      <div className="fixed top-0 left-0 right-0 max-w-md mx-auto flex justify-center items-center pointer-events-none z-40"
        style={{ height: refreshing ? 40 : pull, opacity: refreshing ? 1 : Math.min(pull / THRESH, 1), transition: startY.current == null ? "height 0.25s ease-out, opacity 0.25s ease-out" : "none" }}>
        <i className={`ti ti-refresh text-[color:var(--sub)] text-xl ${refreshing ? "animate-spin" : ""}`}
          style={{ transform: refreshing ? "none" : `rotate(${pull * 4}deg)` }} aria-hidden="true" />
      </div>
      {children}
    </div>
  );
}
