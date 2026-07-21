import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getCurrentLedgerId, addMember, deleteMember,
  addIncomeSource, updateIncomeSource, deleteIncomeSource,
} from "../lib/api";
import { useMembers, useIncomeSources, useMyProfile } from "../hooks/useLiveData";
import { updateMyName } from "../lib/api";
import { useAuth } from "../lib/auth";
import Header from "../components/Header";
import IncomeSourceEditSheet from "../components/IncomeSourceEditSheet";

type EditingSrc = { id?: string; name: string; amount: number; day: number } | null;

export default function Settings() {
  const nav = useNavigate();
  const { signOut } = useAuth();
  const members = useMembers();
  const incomeSources = useIncomeSources();
  const me = useMyProfile();
  const [memberName, setMemberName] = useState("");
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
          <p className="px-3 py-2.5 text-[11px] text-neutral-500 border-b border-neutral-200">구성원 (이 가계부)</p>
          {members.map((mm) => (
            <div key={mm.id} className="flex justify-between items-center px-3 py-2 text-xs border-b border-neutral-100 last:border-0">
              <span>{mm.name}</span>
              <button aria-label="삭제" onClick={() => deleteMember(mm.id!)}><i className="ti ti-trash text-neutral-300" aria-hidden="true" /></button>
            </div>
          ))}
          <div className="flex items-center gap-2 px-3 py-2">
            <input value={memberName} onChange={(e) => setMemberName(e.target.value)} placeholder="이름 (예: 배우자)"
              className="flex-1 text-xs border border-neutral-200 rounded px-2 py-1 outline-none" />
            <button className="text-xs text-[color:var(--accent)]"
              onClick={async () => { const lid = getCurrentLedgerId(); if (lid && memberName) { await addMember(lid, memberName); setMemberName(""); } }}>추가</button>
          </div>
        </div>

        <button onClick={signOut} className="w-full flex items-center gap-2 bg-white border border-neutral-200 rounded-xl px-3 py-3 text-sm text-red-500">
          <i className="ti ti-logout text-base" aria-hidden="true" /> 로그아웃
        </button>
      </div>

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
