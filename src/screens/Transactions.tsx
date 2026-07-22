import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTransactions, useMembers, useMyMembership, useCategories, useCards } from "../hooks/useLiveData";
import { deleteTransaction } from "../lib/api";
import { Transaction } from "../types";
import TxEditSheet from "../components/TxEditSheet";
import TxDetailSheet from "../components/TxDetailSheet";
import Header from "../components/Header";
import RefreshButton from "../components/RefreshButton";

export default function Transactions() {
  const nav = useNavigate();
  const txs = useTransactions();
  const members = useMembers();
  const mine = useMyMembership();
  const categories = useCategories();
  const cards = useCards();
  const cardName = (id?: string) => cards.find((c) => c.id === id)?.name;
  const [q, setQ] = useState("");
  const [editTx, setEditTx] = useState<Transaction | null>(null);
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);
  const [payerFilter, setPayerFilter] = useState<string>("all");

  const filtered = txs.filter((t) => {
    const textOk = t.description.includes(q) || t.category.includes(q);
    let payerOk = true;
    if (payerFilter.startsWith("member:")) payerOk = (t.participantMemberIds ?? []).includes(payerFilter.slice(7));
    return textOk && payerOk;
  });
  const nick = (id: string) => members.find((m) => m.id === id)?.nickname ?? "(나간 멤버)";
  const participantsLabel = (t: typeof txs[number]) =>
    (t.participantMemberIds ?? []).map(nick).join("·") || "-";
  const grouped = filtered.reduce<Record<string, typeof txs>>((acc, t) => {
    (acc[t.date] ??= []).push(t);
    return acc;
  }, {});
  const iconOf = (n: string) => categories.find((c) => c.name === n)?.icon ?? "dots";

  return (
    <>
      <Header title="전체 내역" onBack={() => nav("/")} right={<RefreshButton />} />
      <div className="p-4">
      <div className="flex items-center gap-1.5 px-3 py-2 bg-white border border-neutral-200 rounded-full mb-3">
        <i className="ti ti-search text-neutral-400" aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="검색"
          className="flex-1 text-sm outline-none bg-transparent" />
      </div>

      <div className="flex gap-1.5 flex-wrap mb-2">
        {([["all", "전체"], ...members.map((mm) => [`member:${mm.id}`, mm.id === mine?.id ? "나" : mm.nickname] as [string, string])] as [string, string][]).map(([v, label]) => (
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
                <i className={`ti ti-${t.kind === "income" ? "cash" : iconOf(t.category)} text-lg text-neutral-600`} aria-hidden="true" />
              </div>
              <button className="flex-1 text-left" onClick={() => setDetailTx(t)}>
                <p className="text-sm">{t.description || "(내용 없음)"} <span className="text-[10px] text-neutral-400">· {participantsLabel(t)}</span></p>
                <span className="text-[11px] text-neutral-500">{t.category}
                  {cardName(t.cardId) && <span className="text-neutral-400"> · <i className="ti ti-credit-card text-[10px]" aria-hidden="true" /> {cardName(t.cardId)}</span>}
                  {t.createdBy && <span className="text-neutral-400"> · 입력 {nick(t.createdBy)}</span>}</span>
              </button>
              <span className={`text-sm font-medium ${t.kind === "income" ? "text-[color:var(--accent)]" : ""}`}>
                {t.kind === "income" ? "+" : "-"}{t.amount.toLocaleString()}
              </span>
              <button aria-label="수정" onClick={() => setEditTx(t)}>
                <i className="ti ti-edit text-neutral-300 text-base" aria-hidden="true" />
              </button>
              <button aria-label="삭제" onClick={() => deleteTransaction(t.id!)}>
                <i className="ti ti-trash text-neutral-300 text-base" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      ))}
      {filtered.length === 0 && <p className="text-sm text-neutral-400 mt-6 text-center">내역이 없어요.</p>}

      {editTx && <TxEditSheet tx={editTx} onClose={() => setEditTx(null)} />}
      {detailTx && <TxDetailSheet tx={detailTx} onClose={() => setDetailTx(null)} />}
      </div>
    </>
  );
}
