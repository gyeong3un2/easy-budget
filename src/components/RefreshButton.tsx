import { useState } from "react";
import { refreshData } from "../lib/api";

// 헤더용 새로고침 버튼. 누르면 마운트된 데이터 훅들을 강제 리페치하고,
// 최소 900ms 동안 회전시켜 "굴러가는" 피드백을 확실히 보여준다(연타 방지 포함).
export default function RefreshButton() {
  const [spinning, setSpinning] = useState(false);
  return (
    <button aria-label="새로고침" className="p-1 disabled:opacity-100" disabled={spinning}
      onClick={() => { refreshData(); setSpinning(true); setTimeout(() => setSpinning(false), 900); }}>
      <i className={`ti ti-refresh text-neutral-500 text-xl inline-block ${spinning ? "animate-spin" : ""}`} aria-hidden="true" />
    </button>
  );
}
