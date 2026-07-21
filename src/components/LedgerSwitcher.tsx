import { useState } from "react";
import { useLedgers, useCurrentLedgerId, useMyProfile } from "../hooks/useLiveData";
import { setCurrentLedger, createLedger, renameLedger, deleteLedger } from "../lib/api";
import JoinSheet from "./JoinSheet";

const switchTo = (id: string) => { setCurrentLedger(id); window.dispatchEvent(new Event("ledgerchange")); };

export default function LedgerSwitcher({ onClose }: { onClose: () => void }) {
  const ledgers = useLedgers();
  const currentId = useCurrentLedgerId();
  const me = useMyProfile();
  const [newName, setNewName] = useState("");
  const [join, setJoin] = useState(false);

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        <p className="text-sm font-medium mb-2.5">가계부</p>
        {ledgers.map((l) => (
          <div key={l.id} className="flex items-center gap-2 py-2">
            <button className={`flex-1 text-left text-sm ${l.id === currentId ? "text-[color:var(--accent)] font-medium" : ""}`}
              onClick={() => { switchTo(l.id!); onClose(); }}>
              {l.id === currentId && <i className="ti ti-check mr-1" aria-hidden="true" />}{l.name}
            </button>
            <button aria-label="이름 수정" onClick={async () => {
              const name = prompt("가계부 이름", l.name);
              if (name) await renameLedger(l.id!, name);
            }}><i className="ti ti-edit text-neutral-400 text-base" aria-hidden="true" /></button>
            {ledgers.length > 1 && (
              <button aria-label="삭제" onClick={async () => {
                if (confirm(`'${l.name}' 가계부와 그 내역을 모두 삭제할까요?`)) await deleteLedger(l.id!);
              }}><i className="ti ti-trash text-neutral-300 text-base" aria-hidden="true" /></button>
            )}
          </div>
        ))}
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
