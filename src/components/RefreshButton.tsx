import { useState } from "react";
import { refreshData } from "../lib/api";

// 헤더용 새로고침 버튼. 누르면 마운트된 데이터 훅들을 강제 리페치하고 잠깐 회전 표시.
export default function RefreshButton() {
  const [spinning, setSpinning] = useState(false);
  return (
    <button aria-label="새로고침" className="p-1"
      onClick={() => { refreshData(); setSpinning(true); setTimeout(() => setSpinning(false), 600); }}>
      <i className={`ti ti-refresh text-neutral-500 text-xl ${spinning ? "animate-spin" : ""}`} aria-hidden="true" />
    </button>
  );
}
