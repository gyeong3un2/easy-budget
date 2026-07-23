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
import InlineEdit from "../components/InlineEdit";

export default function LedgerManage() {
  const nav = useNavigate();
  const ledger = useCurrentLedger();
  const members = useMembers();
  const mine = useMyMembership();
  const cur = useCurrentLedgerId();
  const pending = usePendingRequests();
  const [invite, setInvite] = useState(false);
  const [iconPick, setIconPick] = useState(false);
  const AV_COLORS = ["#3182f6", "#f59e0b", "#10b981", "#8b5cf6", "#06b6d4", "#ec4899"];

  return (
    <>
      <Header title="가계부 관리" onBack={() => nav(-1)} />
      <div className="p-4">
        {/* 섹션 1 — 가계부 정보 */}
        <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] shadow-card p-4 mb-3 anim-enter">
          <p className="text-[11px] text-[color:var(--sub)] mb-2">가계부 정보</p>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIconPick(true)}
              className="w-12 h-12 rounded-xl border border-[color:var(--line)] flex items-center justify-center shrink-0 text-[color:var(--accent)]"
              aria-label="아이콘 변경"
            >
              <i className={`ti ti-${ledger?.icon ?? "book"} text-2xl`} aria-hidden="true" />
            </button>
            <InlineEdit
              key={ledger?.id}
              value={ledger?.name ?? ""}
              placeholder="가계부 이름"
              className="flex-1 text-sm"
              onSave={(v) => { if (cur) updateLedger(cur, { name: v }); }}
            />
          </div>
        </div>

        {/* 섹션 2 — 멤버 */}
        <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] overflow-hidden shadow-card mb-3 anim-enter" style={{ animationDelay: "60ms" }}>
          <div className="flex items-center justify-between px-3.5 py-3 border-b border-[color:var(--line)]">
            <span className="text-[11px] text-[color:var(--sub)]">멤버 (이 가계부)</span>
            {cur && (
              <button className="text-xs text-[color:var(--accent)] flex items-center gap-1" onClick={() => setInvite(true)}>
                <i className="ti ti-user-plus text-sm" aria-hidden="true" /> 초대
              </button>
            )}
          </div>
          {members.map((m, i) => (
            <div key={m.id} className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm border-b border-[color:var(--line)] last:border-0">
              <span className="w-8 h-8 rounded-full text-white text-[12px] font-bold flex items-center justify-center shrink-0" style={{ background: AV_COLORS[i % AV_COLORS.length] }}>
                {m.nickname?.[0] ?? "?"}
              </span>
              {m.id === mine?.id ? (
                <InlineEdit value={m.nickname} key={m.id} className="flex-1"
                  onSave={(v) => updateMyNickname(m.id!, v)} />
              ) : (
                <span className="flex-1">{m.nickname}</span>
              )}
              {m.role === "owner" && <span className="text-[10px] text-[color:var(--accent)] bg-[color:var(--bg-accent)] rounded-full px-2 py-0.5">소유자</span>}
              {m.id === mine?.id && <span className="text-[10px] text-[color:var(--sub)]">나</span>}
              {mine?.role === "owner" && m.id !== mine.id && cur && (
                <>
                  <button aria-label="소유권 이양"
                    onClick={() => { if (confirm(`${m.nickname}에게 소유권을 넘길까요?`)) transferOwnership(cur, m.userId); }}>
                    <i className="ti ti-crown text-[color:var(--sub)] text-base" aria-hidden="true" />
                  </button>
                  <button aria-label="내보내기"
                    onClick={() => { if (confirm(`${m.nickname}을(를) 내보낼까요?`)) removeMember(m.id!); }}>
                    <i className="ti ti-user-minus text-[color:var(--faint)] text-base" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          ))}
          {pending.length > 0 && (
            <div className="border-t border-[color:var(--line)]">
              <p className="px-3 py-2 text-[11px] text-[color:var(--sub)]">참여 요청 {pending.length}</p>
              {pending.map((r) => (
                <div key={r.id} className="px-3 py-2 border-b border-[color:var(--line)] last:border-0">
                  <p className="text-sm">{r.nickname} <span className="text-[11px] text-[color:var(--sub)]">· {r.name ?? ""}</span></p>
                  <p className="text-[11px] text-[color:var(--sub)] mb-1.5">{r.email}</p>
                  <div className="flex gap-2">
                    <button onClick={() => approveJoin(r.id!)} className="text-xs text-[color:var(--accent)] border border-[color:var(--accent)] rounded-full px-3 py-1">수락</button>
                    <button onClick={() => rejectJoin(r.id!)} className="text-xs text-[color:var(--sub)] border border-[color:var(--line)] rounded-full px-3 py-1">거절</button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {/* 섹션 3 — 위험 구역 */}
          {mine && cur && (
            <div className="border-t border-[color:var(--line)] px-3 py-2.5">
              {mine.role === "owner" ? (
                members.length === 1 ? (
                  <button className="text-xs text-red-500"
                    onClick={async () => { if (confirm("이 가계부와 그 내역을 모두 삭제할까요?")) { await deleteLedger(cur); window.location.reload(); } }}>
                    가계부 삭제
                  </button>
                ) : (
                  <p className="text-xs text-[color:var(--sub)]">나가려면 먼저 다른 멤버에게 소유권을 넘기세요.</p>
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
