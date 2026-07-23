import { useState } from "react";
import { createLedger, setCurrentLedger } from "../lib/api";
import { useMyProfile } from "../hooks/useLiveData";
import JoinSheet from "../components/JoinSheet";

export default function Onboarding() {
  const me = useMyProfile();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [join, setJoin] = useState(false);

  async function create() {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      const id = await createLedger(name.trim());
      setCurrentLedger(id);
      window.dispatchEvent(new Event("ledgerchange"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-md mx-auto min-h-screen flex flex-col justify-center p-6">
      <div className="w-14 h-14 rounded-2xl bg-[color:var(--bg-accent)] flex items-center justify-center mx-auto mb-4">
        <i className="ti ti-book-2 text-[28px] text-[color:var(--accent)]" aria-hidden="true" />
      </div>
      <p className="text-[20px] font-medium text-center mb-1.5">가계부를 만들어 시작해요</p>
      <p className="text-[13px] text-[color:var(--sub)] text-center leading-relaxed mb-7">혼자 써도, 가족·룸메이트와 함께 써도 좋아요.</p>

      <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && create()}
        placeholder="가계부 이름 (예: 우리집 생활비)"
        className="w-full px-3.5 py-3 border border-[color:var(--line)] rounded-xl text-[15px] outline-none mb-2.5" />
      <button onClick={create} disabled={busy || !name.trim()}
        className="w-full bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium">
        가계부 만들기
      </button>

      <div className="flex items-center gap-2.5 my-4">
        <span className="flex-1 h-px bg-neutral-200" />
        <span className="text-xs text-[color:var(--sub)]">또는</span>
        <span className="flex-1 h-px bg-neutral-200" />
      </div>

      <button onClick={() => setJoin(true)}
        className="w-full flex items-center justify-center gap-1.5 border border-[color:var(--line)] rounded-xl py-3 text-sm text-[color:var(--ink)]">
        <i className="ti ti-ticket text-base" aria-hidden="true" /> 초대 코드로 참여
      </button>

      {join && <JoinSheet defaultName={me.name ?? ""} onClose={() => setJoin(false)} />}
    </div>
  );
}
