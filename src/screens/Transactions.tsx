import { useState } from "react";
import { useTransactions, useMembers } from "../hooks/useLiveData";
import { deleteTransaction, updateTransaction, addUserRule } from "../lib/db";
import { DEFAULT_CATEGORIES } from "../lib/defaults";

export default function Transactions() {
  const txs = useTransactions();
  const members = useMembers();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [payerFilter, setPayerFilter] = useState<string>("all");

  const filtered = txs.filter((t) => {
    const textOk = t.description.includes(q) || t.category.includes(q);
    let payerOk = true;
    if (payerFilter === "me") payerOk = t.includesMe;
    else if (payerFilter.startsWith("member:")) payerOk = (t.participantMemberIds ?? []).includes(Number(payerFilter.slice(7)));
    return textOk && payerOk;
  });
  const participantsLabel = (t: typeof txs[number]) => {
    const names: string[] = [];
    if (t.includesMe) names.push("나");
    for (const id of t.participantMemberIds ?? []) {
      const m = members.find((mm) => mm.id === id);
      if (m) names.push(m.name);
    }
    return names.join("·") || "-";
  };
  const grouped = filtered.reduce<Record<string, typeof txs>>((acc, t) => {
    (acc[t.date] ??= []).push(t);
    return acc;
  }, {});
  const iconOf = (n: string) => DEFAULT_CATEGORIES.find((c) => c.name === n)?.icon ?? "dots";

  async function changeCategory(id: number, description: string, category: string) {
    await updateTransaction(id, { category });
    if (description) await addUserRule(description, category);
    setEditing(null);
  }

  return (
    <div className="p-4">
      <p className="text-[15px] font-medium mb-3">전체 내역</p>
      <div className="flex items-center gap-1.5 px-3 py-2 bg-white border border-neutral-200 rounded-full mb-3">
        <i className="ti ti-search text-neutral-400" aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="검색"
          className="flex-1 text-sm outline-none bg-transparent" />
      </div>

      <div className="flex gap-1.5 flex-wrap mb-2">
        {([["all", "전체"], ["me", "나"], ...members.map((mm) => [`member:${mm.id}`, mm.name] as [string, string])] as [string, string][]).map(([v, label]) => (
          <button key={v} onClick={() => setPayerFilter(v)}
            className={`text-xs rounded-full px-2.5 py-1 border ${payerFilter === v ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-500"}`}>{label}</button>
        ))}
      </div>

      {Object.entries(grouped).map(([date, items]) => (
        <div key={date}>
          <p className="text-[11px] text-neutral-400 mt-3 mb-1.5">{date}</p>
          {items.map((t) => (
            <div key={t.id} className="flex items-center gap-3 py-2">
              <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center">
                <i className={`ti ti-${iconOf(t.category)} text-lg text-neutral-600`} aria-hidden="true" />
              </div>
              <div className="flex-1">
                <p className="text-sm">{t.description || "(내용 없음)"} <span className="text-[10px] text-neutral-400">· {participantsLabel(t)}</span></p>
                {editing === t.id ? (
                  <select autoFocus defaultValue={t.category} className="text-[11px] text-neutral-500 bg-transparent"
                    onChange={(e) => changeCategory(t.id!, t.description, e.target.value)}
                    onBlur={() => setEditing(null)}>
                    {DEFAULT_CATEGORIES.map((c) => <option key={c.name}>{c.name}</option>)}
                  </select>
                ) : (
                  <button className="text-[11px] text-neutral-500" onClick={() => setEditing(t.id!)}>{t.category} ▾</button>
                )}
              </div>
              <span className="text-sm font-medium">{t.amount.toLocaleString()}</span>
              <button aria-label="삭제" onClick={() => deleteTransaction(t.id!)}>
                <i className="ti ti-trash text-neutral-300 text-base" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      ))}
      {filtered.length === 0 && <p className="text-sm text-neutral-400 mt-6 text-center">내역이 없어요.</p>}
    </div>
  );
}
