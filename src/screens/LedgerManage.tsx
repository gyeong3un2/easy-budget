import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  updateLedger, updateMyNickname, approveJoin, rejectJoin,
  deleteLedger, leaveLedger, removeMember, transferOwnership,
} from "../lib/api";
import {
  useMembers, useMyMembership, useCurrentLedger, useCurrentLedgerId, usePendingRequests,
} from "../hooks/useLiveData";
import Header from "../components/Header";
import InviteSheet from "../components/InviteSheet";
import IconPickerSheet from "../components/IconPickerSheet";

export default function LedgerManage() {
  const nav = useNavigate();
  const ledger = useCurrentLedger();
  const members = useMembers();
  const mine = useMyMembership();
  const cur = useCurrentLedgerId();
  const pending = usePendingRequests();
  const [invite, setInvite] = useState(false);
  const [iconPick, setIconPick] = useState(false);

  return (
    <>
      <Header title="가계부 관리" onBack={() => nav("/settings")} />
      <div className="p-4">
        {/* 섹션 1 — 가계부 정보 */}
        <div className="bg-white border border-neutral-200 rounded-xl p-4 mb-3">
          <p className="text-[11px] text-neutral-500 mb-2">가계부 정보</p>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIconPick(true)}
              className="w-12 h-12 rounded-xl border border-neutral-200 flex items-center justify-center shrink-0 text-[color:var(--accent)]"
              aria-label="아이콘 변경"
            >
              <i className={`ti ti-${ledger?.icon ?? "book"} text-2xl`} aria-hidden="true" />
            </button>
            <input
              key={ledger?.id}
              defaultValue={ledger?.name ?? ""}
              placeholder="가계부 이름"
              className="flex-1 text-sm outline-none border-b border-transparent focus:border-neutral-300"
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (cur && v && v !== ledger?.name) updateLedger(cur, { name: v });
              }}
            />
          </div>
        </div>

        {/* 섹션 2 — 멤버 */}
        <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden mb-3">
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-neutral-200">
            <span className="text-[11px] text-neutral-500">멤버 (이 가계부)</span>
            {cur && (
              <button className="text-xs text-[color:var(--accent)] flex items-center gap-1" onClick={() => setInvite(true)}>
                <i className="ti ti-user-plus text-sm" aria-hidden="true" /> 초대
              </button>
            )}
          </div>
          {members.map((m) => (
            <div key={m.id} className="flex items-center gap-2 px-3 py-2 text-sm border-b border-neutral-100 last:border-0">
              {m.id === mine?.id ? (
                <input defaultValue={m.nickname} key={m.id}
                  className="flex-1 outline-none border-b border-transparent focus:border-neutral-300"
                  onBlur={(e) => e.target.value.trim() && updateMyNickname(m.id!, e.target.value.trim())} />
              ) : (
                <span className="flex-1">{m.nickname}</span>
              )}
              {m.role === "owner" && <span className="text-[10px] text-[color:var(--accent)] bg-[color:var(--bg-accent)] rounded-full px-2 py-0.5">소유자</span>}
              {m.id === mine?.id && <span className="text-[10px] text-neutral-400">나</span>}
              {mine?.role === "owner" && m.id !== mine.id && cur && (
                <>
                  <button aria-label="소유권 이양"
                    onClick={() => { if (confirm(`${m.nickname}에게 소유권을 넘길까요?`)) transferOwnership(cur, m.userId); }}>
                    <i className="ti ti-crown text-neutral-400 text-base" aria-hidden="true" />
                  </button>
                  <button aria-label="내보내기"
                    onClick={() => { if (confirm(`${m.nickname}을(를) 내보낼까요?`)) removeMember(m.id!); }}>
                    <i className="ti ti-user-minus text-neutral-300 text-base" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          ))}
          {pending.length > 0 && (
            <div className="border-t border-neutral-100">
              <p className="px-3 py-2 text-[11px] text-neutral-500">참여 요청 {pending.length}</p>
              {pending.map((r) => (
                <div key={r.id} className="px-3 py-2 border-b border-neutral-100 last:border-0">
                  <p className="text-sm">{r.nickname} <span className="text-[11px] text-neutral-400">· {r.name ?? ""}</span></p>
                  <p className="text-[11px] text-neutral-400 mb-1.5">{r.email}</p>
                  <div className="flex gap-2">
                    <button onClick={() => approveJoin(r.id!)} className="text-xs text-[color:var(--accent)] border border-[color:var(--accent)] rounded-full px-3 py-1">수락</button>
                    <button onClick={() => rejectJoin(r.id!)} className="text-xs text-neutral-500 border border-neutral-200 rounded-full px-3 py-1">거절</button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {/* 섹션 3 — 위험 구역 */}
          {mine && cur && (
            <div className="border-t border-neutral-100 px-3 py-2.5">
              {mine.role === "owner" ? (
                members.length === 1 ? (
                  <button className="text-xs text-red-500"
                    onClick={async () => { if (confirm("이 가계부와 그 내역을 모두 삭제할까요?")) { await deleteLedger(cur); window.location.reload(); } }}>
                    가계부 삭제
                  </button>
                ) : (
                  <p className="text-xs text-neutral-400">나가려면 먼저 다른 멤버에게 소유권을 넘기세요.</p>
                )
              ) : (
                <button className="text-xs text-red-500"
                  onClick={async () => { if (confirm("이 가계부에서 나갈까요?")) { await leaveLedger(mine.id!); window.location.reload(); } }}>
                  가계부 나가기
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {invite && cur && <InviteSheet ledgerId={cur} onClose={() => setInvite(false)} />}
      {iconPick && (
        <IconPickerSheet
          current={ledger?.icon}
          onPick={(ic) => { if (cur) updateLedger(cur, { icon: ic }); }}
          onClose={() => setIconPick(false)}
        />
      )}
    </>
  );
}
