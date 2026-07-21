import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { setLedgerIncome, setLedgerIncomeDay, exportJSON, importJSON, getCurrentLedgerId, addMember, deleteMember } from "../lib/db";
import { useMembers, useCurrentLedger } from "../hooks/useLiveData";

export default function Settings() {
  const nav = useNavigate();
  const ledger = useCurrentLedger();
  const members = useMembers();
  const [memberName, setMemberName] = useState("");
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

  return (
    <div className="p-4">
      <p className="text-[15px] font-medium mb-3">설정</p>

      <div className="bg-white border border-neutral-200 rounded-xl p-4 mb-3">
        <p className="text-[11px] text-neutral-500 mb-1">고정 수입 (매월, 없으면 0)</p>
        <input key={`inc-${ledger?.id}`} type="number" defaultValue={ledger?.monthlyIncome || ""} placeholder="0"
          onBlur={async (e) => {
            const lid = await getCurrentLedgerId();
            if (lid != null) await setLedgerIncome(lid, Number(e.target.value) || 0);
          }}
          className="text-xl font-medium outline-none w-full" />
        <div className="flex items-center gap-1.5 mt-2 text-xs text-neutral-500">
          매월
          <input key={`day-${ledger?.id}`} type="number" min={1} max={31} defaultValue={ledger?.fixedIncomeDay ?? 25}
            onBlur={async (e) => {
              const lid = await getCurrentLedgerId();
              if (lid != null) await setLedgerIncomeDay(lid, Number(e.target.value) || 1);
            }}
            className="w-12 border border-neutral-200 rounded px-1 py-0.5" />
          일 입금
        </div>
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
  );
}
