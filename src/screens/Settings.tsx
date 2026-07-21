import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getCurrentLedgerId,
  addIncomeSource, updateIncomeSource, deleteIncomeSource,
  updateMyName, updateMyNickname, approveJoin, rejectJoin,
  deleteLedger, leaveLedger, removeMember, transferOwnership,
} from "../lib/api";
import { useMembers, useMyMembership, useIncomeSources, useMyProfile, useCurrentLedgerId, usePendingRequests } from "../hooks/useLiveData";
import { useAuth } from "../lib/auth";
import Header from "../components/Header";
import IncomeSourceEditSheet from "../components/IncomeSourceEditSheet";
import InviteSheet from "../components/InviteSheet";

type EditingSrc = { id?: string; name: string; amount: number; day: number } | null;

export default function Settings() {
  const nav = useNavigate();
  const { signOut } = useAuth();
  const members = useMembers();
  const mine = useMyMembership();
  const incomeSources = useIncomeSources();
  const me = useMyProfile();
  const cur = useCurrentLedgerId();
  const pending = usePendingRequests();
  const [invite, setInvite] = useState(false);
  const [editingSrc, setEditingSrc] = useState<EditingSrc>(null);

  async function saveSource(name: string, amount: number, day: number) {
    if (editingSrc?.id != null) {
      await updateIncomeSource(editingSrc.id, { name, amount, day });
    } else {
      const lid = getCurrentLedgerId();
      if (lid) await addIncomeSource(lid, name, amount, day);
    }
    setEditingSrc(null);
  }

  return (
    <>
      <Header title="설정" />
      <div className="p-4">
        <div className="bg-white border border-neutral-200 rounded-xl p-4 mb-3">
          <p className="text-[11px] text-neutral-500 mb-2">내 계정</p>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-[11px] text-neutral-400 w-10">이름</span>
            <input key={me.id} defaultValue={me.name ?? ""} placeholder="이름"
              className="flex-1 text-sm outline-none border-b border-transparent focus:border-neutral-300"
              onBlur={(e) => e.target.value.trim() && updateMyName(e.target.value)} />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-neutral-400 w-10">이메일</span>
            <span className="flex-1 text-sm text-neutral-500">{me.email}</span>
          </div>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden mb-3">
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-neutral-200">
            <span className="text-[11px] text-neutral-500">고정 수입 (매월)</span>
            <button className="text-xs text-[color:var(--accent)] flex items-center gap-1"
              onClick={() => setEditingSrc({ name: "", amount: 0, day: 25 })}>
              <i className="ti ti-plus text-sm" aria-hidden="true" /> 추가
            </button>
          </div>
          {incomeSources.length === 0 && <p className="px-3 py-3 text-xs text-neutral-400">"추가"로 월급 등 고정 수입을 등록하세요.</p>}
          {incomeSources.map((s) => (
            <div key={s.id} className="flex items-center gap-2 px-3 py-2.5 text-sm border-b border-neutral-100 last:border-0">
              <div className="flex-1 min-w-0">
                <p className="truncate">{s.name}</p>
                <p className="text-[11px] text-neutral-400">매월 {s.day}일 입금</p>
              </div>
              <span className="text-sm font-medium">{s.amount.toLocaleString()}</span>
              <button aria-label="수정" onClick={() => setEditingSrc({ id: s.id, name: s.name, amount: s.amount, day: s.day })}>
                <i className="ti ti-edit text-neutral-400 text-base" aria-hidden="true" />
              </button>
              <button aria-label="삭제" onClick={() => deleteIncomeSource(s.id!)}>
                <i className="ti ti-trash text-neutral-300 text-base" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>

        <button onClick={() => nav("/categories")}
          className="w-full flex items-center justify-between bg-white border border-neutral-200 rounded-xl px-4 py-3.5 text-sm mb-3">
          <span>카테고리 · 자동분류 관리</span>
          <i className="ti ti-chevron-right text-neutral-400" aria-hidden="true" />
        </button>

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

        <button onClick={signOut} className="w-full flex items-center gap-2 bg-white border border-neutral-200 rounded-xl px-3 py-3 text-sm text-red-500">
          <i className="ti ti-logout text-base" aria-hidden="true" /> 로그아웃
        </button>
      </div>

      {invite && cur && <InviteSheet ledgerId={cur} onClose={() => setInvite(false)} />}

      {editingSrc && (
        <IncomeSourceEditSheet
          title={editingSrc.id == null ? "고정 수입 추가" : "고정 수입 수정"}
          initialName={editingSrc.name}
          initialAmount={editingSrc.amount}
          initialDay={editingSrc.day}
          onClose={() => setEditingSrc(null)}
          onSave={saveSource}
        />
      )}
    </>
  );
}
