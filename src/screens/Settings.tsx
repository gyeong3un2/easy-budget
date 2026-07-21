import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  exportJSON, importJSON, getCurrentLedgerId, addMember, deleteMember,
  addIncomeSource, updateIncomeSource, deleteIncomeSource,
} from "../lib/db";
import { useMembers, useIncomeSources } from "../hooks/useLiveData";
import Header from "../components/Header";
import IncomeSourceEditSheet from "../components/IncomeSourceEditSheet";

type EditingSrc = { id?: number; name: string; amount: number; day: number } | null;

export default function Settings() {
  const nav = useNavigate();
  const members = useMembers();
  const incomeSources = useIncomeSources();
  const [memberName, setMemberName] = useState("");
  const [editingSrc, setEditingSrc] = useState<EditingSrc>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function download() {
    const blob = new Blob([await exportJSON()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `simple-budget-${Date.now()}.json`; a.click();
    URL.revokeObjectURL(url);
  }
  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!confirm("불러오면 지금 저장된 모든 데이터가 백업 파일 내용으로 덮어써집니다. 계속할까요?")) return;
    await importJSON(await file.text());
    alert("복원 완료");
  }
  async function saveSource(name: string, amount: number, day: number) {
    if (editingSrc?.id != null) {
      await updateIncomeSource(editingSrc.id, { name, amount, day });
    } else {
      const lid = await getCurrentLedgerId();
      if (lid != null) await addIncomeSource(lid, name, amount, day);
    }
    setEditingSrc(null);
  }

  return (
    <>
      <Header title="설정" />
      <div className="p-4">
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
              onClick={async () => { const lid = await getCurrentLedgerId(); if (lid != null && memberName) { await addMember(lid, memberName); setMemberName(""); } }}>추가</button>
          </div>
        </div>

        <button onClick={download} className="w-full flex items-center gap-2 bg-white border border-neutral-200 rounded-xl px-3 py-3 text-sm mb-2">
          <i className="ti ti-download text-neutral-500" aria-hidden="true" /> 데이터 백업 (JSON)
        </button>
        <button onClick={() => fileRef.current?.click()} className="w-full flex items-center gap-2 bg-white border border-neutral-200 rounded-xl px-3 py-3 text-sm">
          <i className="ti ti-upload text-neutral-500" aria-hidden="true" /> 백업 불러오기
        </button>
        <input ref={fileRef} type="file" accept="application/json" hidden onChange={upload} />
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
