import { useState } from "react";
import { requestJoin } from "../lib/api";

export default function JoinSheet({ defaultName, onClose }: { defaultName: string; onClose: () => void }) {
  const [code, setCode] = useState("");
  const [nickname, setNickname] = useState(defaultName);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setErr(""); setBusy(true);
    try { await requestJoin(code.trim(), nickname.trim()); setDone(true); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        {done ? (
          <div className="text-center py-4">
            <i className="ti ti-clock text-3xl text-[color:var(--accent)]" aria-hidden="true" />
            <p className="text-[15px] font-medium mt-2">승인 대기 중</p>
            <p className="text-xs text-neutral-500 mt-1">멤버가 수락하면 가계부가 나타나요.</p>
            <button onClick={onClose} className="w-full bg-[color:var(--accent)] text-white rounded-xl py-3 text-sm font-medium mt-4">확인</button>
          </div>
        ) : (
          <>
            <p className="text-[15px] font-medium mb-3">초대 코드로 참여</p>
            <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" placeholder="초대 코드 8자리"
              className="w-full px-3.5 py-3 border border-neutral-200 rounded-xl text-[15px] outline-none mb-2.5" />
            <input value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="이 가계부에서 쓸 이름"
              className="w-full px-3.5 py-3 border border-neutral-200 rounded-xl text-[15px] outline-none mb-1" />
            <p className="text-[11px] text-neutral-400 mb-3">기본값은 내 계정 이름이에요. 바꿔도 됩니다.</p>
            {err && <p className="text-xs text-red-500 mb-2">{err}</p>}
            <button onClick={submit} disabled={busy || !code || !nickname}
              className="w-full bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium">참여 요청 보내기</button>
          </>
        )}
      </div>
    </div>
  );
}
