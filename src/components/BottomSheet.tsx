import { ReactNode, useEffect, useRef, useState } from "react";

// 공용 하단 시트: 백드롭 페이드 + 패널 slide-up 등장 + 핸들 스와이프-다운으로 닫기.
// 사용: <BottomSheet onClose={...} footer={<button>저장</button>}>...내용...</BottomSheet>
// - 내용(children)은 가운데서 스크롤되고, footer는 하단에 고정돼 항상 보인다(짧은 창·키보드에서 잘림 방지).
// - VisualViewport로 실제 보이는 영역을 추적해 소프트 키보드 위에 시트를 올린다(iOS 포함).
const readViewport = () => {
  const vv = typeof window !== "undefined" ? window.visualViewport : null;
  return { height: vv?.height ?? 0, offsetTop: vv?.offsetTop ?? 0 };
};

export default function BottomSheet({ onClose, children, footer }: { onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const [shown, setShown] = useState(false);
  const [drag, setDrag] = useState(0);
  const [closing, setClosing] = useState(false);
  const [vp, setVp] = useState(readViewport);
  const startY = useRef<number | null>(null);
  const dragging = useRef(false);

  useEffect(() => { const id = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(id); }, []);

  // 키보드/브라우저 UI 변화에 따라 실제 보이는 영역을 추적한다.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setVp({ height: vv.height, offsetTop: vv.offsetTop });
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => { vv.removeEventListener("resize", update); vv.removeEventListener("scroll", update); };
  }, []);

  const close = () => { setClosing(true); startY.current = null; dragging.current = false; setTimeout(onClose, 250); };
  const transform = closing || !shown ? "translateY(100%)" : `translateY(${drag}px)`;
  // fixed 래퍼를 실제 보이는 영역(visualViewport)에 맞춰 시트를 키보드 위에 앉힌다.
  const wrapStyle = vp.height ? { top: vp.offsetTop, height: vp.height, bottom: "auto" as const } : undefined;

  return (
    <div className="fixed inset-0 z-50 flex items-end" style={wrapStyle} onClick={close}>
      <div className="absolute inset-0 bg-black/40" style={{ opacity: closing || !shown ? 0 : 1, transition: "opacity 0.28s ease" }} aria-hidden="true" />
      <div className="relative w-full max-w-md mx-auto bg-[color:var(--card)] rounded-t-2xl flex flex-col max-h-[calc(100%-12px)]" onClick={(e) => e.stopPropagation()}
        style={{ transform, transition: dragging.current ? "none" : "transform 0.28s cubic-bezier(.32,.72,0,1)" }}>
        <div className="shrink-0 pt-3 pb-3 flex justify-center touch-none cursor-grab active:cursor-grabbing"
          onTouchStart={(e) => { startY.current = e.touches[0].clientY; dragging.current = true; }}
          onTouchMove={(e) => { if (startY.current == null) return; setDrag(Math.max(0, e.touches[0].clientY - startY.current)); }}
          onTouchEnd={() => { dragging.current = false; if (drag > 80) close(); else setDrag(0); startY.current = null; }}>
          <div className="w-9 h-1 bg-neutral-300 rounded-full" />
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pb-4">
          {children}
        </div>
        {footer != null && (
          <div className="shrink-0 px-4 pt-2.5 pb-[calc(1rem_+_env(safe-area-inset-bottom))] border-t border-[color:var(--line)] bg-[color:var(--card)]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
