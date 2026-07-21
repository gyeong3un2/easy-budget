import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  exportJSON, importJSON, getCurrentLedgerId, addMember, deleteMember,
  addIncomeSource, updateIncomeSource, deleteIncomeSource,
} from "../lib/db";
import { useMembers, useIncomeSources } from "../hooks/useLiveData";
import Header from "../components/Header";
import CommaInput from "../components/CommaInput";

export default function Settings() {
  const nav = useNavigate();
  const members = useMembers();
  const incomeSources = useIncomeSources();
  const [memberName, setMemberName] = useState("");
  const [srcName, setSrcName] = useState("");
  const [srcAmount, setSrcAmount] = useState(0);
  const [srcDay, setSrcDay] = useState(25);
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
  async function addSource() {
    const lid = await getCurrentLedgerId();
    if (lid != null && srcName.trim() && srcAmount > 0) {
      await addIncomeSource(lid, srcName.trim(), srcAmount, srcDay);
      setSrcName(""); setSrcAmount(0); setSrcDay(25);
    }
  }

  return (
    <>
      <Header title="설정" />
      <div className="p-4">
        <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden mb-3">
          <p className="px-3 py-2.5 text-[11px] text-neutral-500 border-b border-neutral-200">고정 수입 (매월)</p>
          {incomeSources.map((s) => (
            <div key={s.id} className="px-3 py-2.5 border-b border-neutral-100 last:border-0">
              <div className="flex items-center gap-2 mb-1">
                <input defaultValue={s.name} placeholder="이름"
                  className="flex-1 min-w-0 text-sm outline-none border-b border-transparent focus:border-neutral-300"
                  onBlur={(e) => updateIncomeSource(s.id!, { name: e.target.value.trim() || s.name })} />
                <CommaInput value={s.amount} onCommit={(n) => updateIncomeSource(s.id!, { amount: n })}
                  className="w-32 text-right text-sm font-medium outline-none border-b border-transparent focus:border-neutral-300" />
                <button aria-label="삭제" onClick={() => deleteIncomeSource(s.id!)}><i className="ti ti-trash text-neutral-300 text-base" aria-hidden="true" /></button>
              </div>
              <div className="flex items-center gap-1 text-[11px] text-neutral-400">
                매월
                <input type="number" min={1} max={31} defaultValue={s.day}
                  className="w-10 text-xs text-right border border-neutral-200 rounded px-1 py-0.5"
                  onBlur={(e) => updateIncomeSource(s.id!, { day: Number(e.target.value) || 1 })} />
                일 입금
              </div>
            </div>
          ))}
          <div className="px-3 py-2.5">
            <div className="flex items-center gap-2 mb-1.5">
              <input value={srcName} onChange={(e) => setSrcName(e.target.value)} placeholder="이름 (예: 월급)"
                className="flex-1 min-w-0 text-xs border border-neutral-200 rounded px-2 py-1.5 outline-none" />
              <CommaInput key={`new-${incomeSources.length}`} value={srcAmount} onCommit={setSrcAmount} placeholder="금액"
                className="w-32 text-right text-xs border border-neutral-200 rounded px-2 py-1.5 outline-none" />
            </div>
            <div className="flex items-center gap-1 text-[11px] text-neutral-400">
              매월
              <input type="number" min={1} max={31} value={srcDay} onChange={(e) => setSrcDay(Number(e.target.value) || 1)}
                className="w-10 text-xs text-right border border-neutral-200 rounded px-1 py-0.5 outline-none" />
              일 입금
              <button className="ml-auto text-xs text-[color:var(--accent)]" onClick={addSource}>추가</button>
            </div>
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
    </>
  );
}
