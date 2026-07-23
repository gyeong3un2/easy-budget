import { ReactNode, useEffect, useRef, useState } from "react";

// 공용 하단 시트: 백드롭 페이드 + 패널 slide-up 등장 + 핸들 스와이프-다운으로 닫기.
// 사용: <BottomSheet onClose={...}>...내용...</BottomSheet> (패널 패딩·그래버 내장)
export default function BottomSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const [shown, setShown] = useState(false);
  const [drag, setDrag] = useState(0);
  const [closing, setClosing] = useState(false);
  const startY = useRef<number | null>(null);
  const dragging = useRef(false);

  useEffect(() => { const id = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(id); }, []);

  const close = () => { setClosing(true); startY.current = null; dragging.current = false; setTimeout(onClose, 250); };
  const transform = closing || !shown ? "translateY(100%)" : `translateY(${drag}px)`;

  return (
    <div className="fixed inset-0 z-50 flex items-end" onClick={close}>
      <div className="absolute inset-0 bg-black/40" style={{ opacity: closing || !shown ? 0 : 1, transition: "opacity 0.28s ease" }} aria-hidden="true" />
      <div className="relative w-full max-w-md mx-auto bg-[color:var(--card)] rounded-t-2xl flex flex-col max-h-[90dvh]" onClick={(e) => e.stopPropagation()}
        style={{ transform, transition: dragging.current ? "none" : "transform 0.28s cubic-bezier(.32,.72,0,1)" }}>
        <div className="shrink-0 pt-3 pb-3 flex justify-center touch-none cursor-grab active:cursor-grabbing"
          onTouchStart={(e) => { startY.current = e.touches[0].clientY; dragging.current = true; }}
          onTouchMove={(e) => { if (startY.current == null) return; setDrag(Math.max(0, e.touches[0].clientY - startY.current)); }}
          onTouchEnd={() => { dragging.current = false; if (drag > 80) close(); else setDrag(0); startY.current = null; }}>
          <div className="w-9 h-1 bg-neutral-300 rounded-full" />
        </div>
        <div className="overflow-y-auto overscroll-contain px-4 pb-6">
          {children}
        </div>
      </div>
    </div>
  );
}
