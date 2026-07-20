import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { db, setLedgerIncome, setLedgerIncomeDay, addUserRule, exportJSON, importJSON, getCurrentLedgerId, addCard, updateCard, deleteCard, addMember, deleteMember } from "../lib/db";
import { DEFAULT_CATEGORIES } from "../lib/defaults";
import { useCards, useMembers, useCurrentLedger } from "../hooks/useLiveData";

export default function Settings() {
  const nav = useNavigate();
  const rules = useLiveQuery(() => db.rules.toArray(), []) ?? [];
  const ledger = useCurrentLedger();
  const cards = useCards();
  const members = useMembers();
  const [memberName, setMemberName] = useState("");
  const [kw, setKw] = useState("");
  const [cat, setCat] = useState(DEFAULT_CATEGORIES[0].name);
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
    if (file) { await importJSON(await file.text()); alert("복원 완료"); }
  }

  return (
    <div className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <button aria-label="뒤로" onClick={() => nav(-1)}><i className="ti ti-arrow-left text-neutral-500" aria-hidden="true" /></button>
        <span className="text-[15px] font-medium">설정</span>
      </div>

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

      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden mb-3">
        <p className="px-3 py-2.5 text-[11px] text-neutral-500 border-b border-neutral-200">카테고리 사전</p>
        {rules.map((r) => (
          <div key={r.id} className="flex justify-between px-3 py-2 text-xs border-b border-neutral-100 last:border-0">
            <span>{r.keyword}{r.source === "user" && " ·직접"}</span><span className="text-neutral-500">{r.category}</span>
          </div>
        ))}
        <div className="flex items-center gap-2 px-3 py-2">
          <input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="키워드"
            className="flex-1 text-xs border border-neutral-200 rounded px-2 py-1 outline-none" />
          <select value={cat} onChange={(e) => setCat(e.target.value)} className="text-xs">
            {DEFAULT_CATEGORIES.map((c) => <option key={c.name}>{c.name}</option>)}
          </select>
          <button className="text-xs text-[color:var(--accent)]"
            onClick={async () => { if (kw) { await addUserRule(kw, cat); setKw(""); } }}>추가</button>
        </div>
      </div>

      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden mb-3">
        <p className="px-3 py-2.5 text-[11px] text-neutral-500 border-b border-neutral-200">카드</p>
        {cards.map((c) => (
          <div key={c.id} className="px-3 py-2 border-b border-neutral-100 last:border-0 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-medium">{c.name}</span>
              <select value={c.type} onChange={(e) => updateCard(c.id!, { type: e.target.value as "credit" | "check" })} className="text-xs">
                <option value="credit">신용</option>
                <option value="check">체크</option>
              </select>
              <label className="flex items-center gap-1 text-neutral-500">
                <input type="checkbox" checked={c.isDefault} onChange={() => updateCard(c.id!, { isDefault: true })} />기본
              </label>
              <button aria-label="삭제" className="ml-auto" onClick={() => deleteCard(c.id!)}><i className="ti ti-trash text-neutral-300" aria-hidden="true" /></button>
            </div>
            {c.type === "credit" && (
              <div className="flex items-center gap-2 mt-1 text-neutral-500">
                결제일<input type="number" defaultValue={c.paymentDay} className="w-12 border border-neutral-200 rounded px-1" onBlur={(e) => updateCard(c.id!, { paymentDay: Number(e.target.value) })} />
                시작일<input type="number" defaultValue={c.cycleStartDay} className="w-12 border border-neutral-200 rounded px-1" onBlur={(e) => updateCard(c.id!, { cycleStartDay: Number(e.target.value) })} />
                +월<input type="number" defaultValue={c.paymentMonthOffset} className="w-10 border border-neutral-200 rounded px-1" onBlur={(e) => updateCard(c.id!, { paymentMonthOffset: Number(e.target.value) })} />
              </div>
            )}
          </div>
        ))}
        <button className="px-3 py-2 text-xs text-[color:var(--accent)] flex items-center gap-1"
          onClick={async () => {
            const name = prompt("카드 이름");
            const lid = await getCurrentLedgerId();
            if (name && lid != null) addCard({ ledgerId: lid, name, type: "credit", color: "blue", isDefault: cards.length === 0, paymentDay: 1, cycleStartDay: 1, paymentMonthOffset: 1 });
          }}>
          <i className="ti ti-plus text-sm" aria-hidden="true" /> 카드 추가
        </button>
      </div>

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
