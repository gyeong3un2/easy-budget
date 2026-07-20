import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { db, setLedgerIncome, addUserRule, exportJSON, importJSON, getCurrentLedgerId } from "../lib/db";
import { DEFAULT_CATEGORIES } from "../lib/defaults";

export default function Settings() {
  const nav = useNavigate();
  const rules = useLiveQuery(() => db.rules.toArray(), []) ?? [];
  const income = useLiveQuery(async () => {
    const lid = (await db.settings.get(1))?.currentLedgerId;
    return lid != null ? (await db.ledgers.get(lid))?.monthlyIncome ?? 0 : 0;
  }, []) ?? 0;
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
        <p className="text-[11px] text-neutral-500 mb-1">월 수입</p>
        <input type="number" defaultValue={income || ""} placeholder="0"
          onBlur={async (e) => {
            const lid = await getCurrentLedgerId();
            if (lid != null) await setLedgerIncome(lid, Number(e.target.value) || 0);
          }}
          className="text-xl font-medium outline-none w-full" />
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
