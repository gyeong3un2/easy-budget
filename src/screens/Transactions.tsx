import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTransactions, useMembers, useMyMembership, useCategories, useCards } from "../hooks/useLiveData";
import { catHex } from "../lib/categoryColor";
import { Transaction } from "../types";
import TxDetailSheet from "../components/TxDetailSheet";
import Header from "../components/Header";

export default function Transactions() {
  const nav = useNavigate();
  const txs = useTransactions();
  const members = useMembers();
  const mine = useMyMembership();
  const categories = useCategories();
  const cards = useCards();
  const cardName = (id?: string) => cards.find((c) => c.id === id)?.name;
  const catOf = (n: string) => categories.find((c) => c.name === n);
  const nick = (id: string) => members.find((m) => m.id === id)?.nickname ?? "(나간 멤버)";
  const [q, setQ] = useState("");
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);
  const [payerFilter, setPayerFilter] = useState<string>("all");

  const filtered = txs.filter((t) => {
    const textOk = t.description.includes(q) || t.category.includes(q);
    let payerOk = true;
    if (payerFilter.startsWith("member:")) payerOk = (t.participantMemberIds ?? []).includes(payerFilter.slice(7));
    return textOk && payerOk;
  });
  const grouped = filtered.reduce<Record<string, Transaction[]>>((acc, t) => {
    (acc[t.date] ??= []).push(t);
    return acc;
  }, {});

  return (
    <>
      <Header title="내역" onBack={() => nav("/")} />
      <div className="p-4 space-y-3">
        <div className="flex items-center gap-2 px-3.5 py-2.5 bg-[color:var(--chip)] rounded-2xl">
          <i className="ti ti-search text-[color:var(--faint)]" aria-hidden="true" />
          <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} value={q} onChange={(e) => setQ(e.target.value)} placeholder="검색"
            className="flex-1 text-sm outline-none bg-transparent" />
        </div>

        {members.length > 1 && (
          <div className="flex gap-1.5 flex-wrap">
            {([["all", "전체"], ...members.map((mm) => [`member:${mm.id}`, mm.id === mine?.id ? "나" : mm.nickname] as [string, string])] as [string, string][]).map(([v, label]) => (
              <button key={v} onClick={() => setPayerFilter(v)}
                className={`text-xs rounded-full px-3 py-1.5 border font-medium ${payerFilter === v ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-[color:var(--line)] text-[color:var(--sub)]"}`}>{label}</button>
            ))}
          </div>
        )}

        {Object.entries(grouped).map(([date, items]) => {
          const dayExp = items.filter((t) => t.kind !== "income").reduce((s, t) => s + t.amount, 0);
          return (
            <div key={date}>
              <p className="text-[12px] text-[color:var(--sub)] font-semibold mb-1.5 mt-1 px-1">
                {date.replace(/-/g, ". ")}{dayExp > 0 && <span className="text-[color:var(--faint)]"> · 지출 {dayExp.toLocaleString()}</span>}
              </p>
              <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] p-4 shadow-card">
                {items.map((t) => {
                  const c = catOf(t.category);
                  const hex = t.kind === "income" ? "#0ea5e9" : catHex(c?.color);
                  const parts: string[] = [t.category];
                  const cn = cardName(t.cardId); if (cn) parts.push(cn);
                  const who = (t.participantMemberIds ?? []).map(nick).filter(Boolean) as string[];
                  if (who.length) parts.push(who.join("·"));
                  return (
                    <button key={t.id} className="w-full flex items-center gap-3 py-2.5 text-left" onClick={() => setDetailTx(t)}>
                      <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{ background: `color-mix(in srgb, ${hex} 16%, transparent)`, color: hex }}>
                        <i className={`ti ti-${t.kind === "income" ? "cash" : c?.icon ?? "dots"} text-lg`} aria-hidden="true" />
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{t.description || t.category}</p>
                        <p className="text-[11.5px] text-[color:var(--faint)] truncate">{parts.join(" · ")}</p>
                      </div>
                      <span className={`text-sm font-bold tabular-nums ${t.kind === "income" ? "text-[color:var(--good)]" : ""}`}>
                        {t.kind === "income" ? "+" : "-"}{t.amount.toLocaleString()}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && <p className="text-sm text-[color:var(--faint)] mt-6 text-center">내역이 없어요.</p>}

        {detailTx && <TxDetailSheet tx={detailTx} onClose={() => setDetailTx(null)} />}
      </div>
    </>
  );
}
