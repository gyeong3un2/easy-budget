import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLedgers, useCurrentLedgerId, useMyProfile, useLedgerMeta } from "../hooks/useLiveData";
import { setCurrentLedger, createLedger } from "../lib/api";
import JoinSheet from "./JoinSheet";

const switchTo = (id: string) => { setCurrentLedger(id); window.dispatchEvent(new Event("ledgerchange")); };

export default function LedgerSwitcher({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  const ledgers = useLedgers();
  const currentId = useCurrentLedgerId();
  const meta = useLedgerMeta();
  const me = useMyProfile();
  const [newName, setNewName] = useState("");
  const [join, setJoin] = useState(false);

  const totalPending = Object.values(meta).reduce((s, m) => s + m.pending, 0);

  // 행의 관리/수정 버튼 → 그 가계부로 전환 후 관리 화면. 현재 가계부면 전환 없이 이동.
  const manage = (id: string) => { if (id !== currentId) switchTo(id); nav("/ledger"); onClose(); };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        <div className="flex items-center justify-between mb-2.5">
          <p className="text-sm font-medium">가계부</p>
          {totalPending > 0 && (
            <span className="flex items-center gap-1 text-[11px] text-neutral-500">
              <i className="ti ti-bell text-sm" aria-hidden="true" /> 대기 요청
              <span className="text-[10px] text-[color:var(--accent)] bg-[color:var(--bg-accent)] rounded-full px-1.5">{totalPending}</span>
            </span>
          )}
        </div>

        {ledgers.map((l) => {
          const info = meta[l.id!];
          const isCurrent = l.id === currentId;
          const isOwner = info?.myRole === "owner";
          const count = info?.count ?? 1;
          return (
            <div key={l.id}
              className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 mb-1.5 border ${isCurrent ? "border-[color:var(--accent)] bg-[color:var(--bg-accent)]" : "border-neutral-200"}`}>
              {isCurrent && <i className="ti ti-check text-[color:var(--accent)] text-base" aria-hidden="true" />}
              <i className={`ti ti-${l.icon ?? "book"} text-lg ${isCurrent ? "text-[color:var(--accent)]" : "text-neutral-500"}`} aria-hidden="true" />
              <button className="flex-1 min-w-0 text-left" onClick={() => { switchTo(l.id!); onClose(); }}>
                <p className={`text-sm truncate ${isCurrent ? "text-[color:var(--accent)] font-medium" : ""}`}>{l.name}</p>
                <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-neutral-500">
                  <span className={`rounded-full px-1.5 py-0.5 ${isOwner ? "text-[color:var(--accent)] bg-white" : "text-neutral-500 bg-neutral-100"}`}>
                    {isOwner ? "소유자" : "공유됨"}
                  </span>
                  <span className="flex items-center gap-0.5">
                    <i className="ti ti-users text-xs" aria-hidden="true" />
                    {count > 1 ? `멤버 ${count}` : "나만"}
                  </span>
                  {!isOwner && info?.myNickname && <span>· 별명 {info.myNickname}</span>}
                  {info && info.pending > 0 && (
                    <span className="text-[10px] text-[color:var(--accent)] bg-white rounded-full px-1.5">요청 {info.pending}</span>
                  )}
                </div>
              </button>
              <button aria-label={isCurrent ? "가계부 관리" : "가계부 수정"} onClick={() => manage(l.id!)}>
                <i className={`ti ${isCurrent ? "ti-settings" : "ti-edit"} text-neutral-400 text-base`} aria-hidden="true" />
              </button>
            </div>
          );
        })}

        <div className="flex items-center gap-2 mt-2 pt-3 border-t border-neutral-100">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="새 가계부 이름"
            className="flex-1 text-sm border border-neutral-200 rounded-lg px-3 py-2 outline-none" />
          <button className="text-sm text-[color:var(--accent)]"
            onClick={async () => { if (newName) { const id = await createLedger(newName); switchTo(id); setNewName(""); onClose(); } }}>추가</button>
        </div>
        <button className="w-full flex items-center justify-center gap-1.5 mt-2 text-sm text-neutral-600 py-2"
          onClick={() => setJoin(true)}>
          <i className="ti ti-ticket text-base" aria-hidden="true" /> 초대 코드로 참여
        </button>
      </div>
      {join && <JoinSheet defaultName={me.name ?? ""} onClose={() => setJoin(false)} />}
    </div>
  );
}
