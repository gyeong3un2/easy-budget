import { useEffect, useMemo, useRef, useState } from "react";
import { parseExpense } from "../lib/parser";
import { categorize } from "../lib/categorizer";
import { addTransaction, updateTransaction, getRules, getCurrentLedgerId, listCards, getDefaultCard, listMembers } from "../lib/db";
import { useCategories } from "../hooks/useLiveData";
import { CategoryRule, Card, TxKind, Transaction } from "../types";

const today = () => new Date().toISOString().slice(0, 10);

export default function QuickAddSheet({ onClose, initialDate, editTx }: { onClose: () => void; initialDate?: string; editTx?: Transaction }) {
  const categories = useCategories();
  const [kind, setKind] = useState<TxKind>(editTx?.kind ?? "expense");
  const [text, setText] = useState(editTx ? (editTx.rawText || `${editTx.description} ${editTx.amount}`) : "");
  const [date, setDate] = useState(editTx?.date ?? initialDate ?? today());
  const [rules, setRules] = useState<CategoryRule[]>([]);
  const [override, setOverride] = useState<string | null>(editTx && editTx.kind !== "income" ? editTx.category : null);
  const [cards, setCards] = useState<Card[]>([]);
  const [cardId, setCardId] = useState<number | undefined>(editTx?.cardId);
  const [members, setMembers] = useState<{ id?: number; name: string }[]>([]);
  const [includesMe, setIncludesMe] = useState(editTx?.includesMe ?? true);
  const [participantIds, setParticipantIds] = useState<number[]>(editTx?.participantMemberIds ?? []);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getRules().then(setRules);
    getCurrentLedgerId().then((lid) => {
      if (lid == null) return;
      listCards(lid).then(setCards);
      if (!editTx) getDefaultCard(lid).then((c) => setCardId(c?.id));
      listMembers(lid).then(setMembers);
    });
    inputRef.current?.focus();
  }, []);

  const parsed = useMemo(() => parseExpense(text), [text]);
  const autoCategory = useMemo(() => categorize(parsed.description, rules), [parsed.description, rules]);
  const category = override ?? autoCategory;
  const isIncome = kind === "income";

  async function save() {
    if (parsed.amount == null || parsed.amount <= 0) return;
    const ledgerId = await getCurrentLedgerId();
    if (ledgerId == null) return;
    const fields = {
      ledgerId,
      kind,
      amount: parsed.amount,
      description: parsed.description,
      category: isIncome ? "수입" : category,
      rawText: text,
      date,
      includesMe: isIncome ? true : includesMe,
      participantMemberIds: isIncome ? [] : participantIds,
      cardId: isIncome ? undefined : cardId,
      settlement: !isIncome && cards.find((c) => c.id === cardId)?.type === "credit" ? (editTx?.settlement ?? "pending") : undefined,
    };
    if (editTx?.id != null) {
      await updateTransaction(editTx.id, fields);
    } else {
      await addTransaction({ ...fields, createdAt: Date.now() });
    }
    onClose();
  }

  const tab = (active: boolean, color: string) =>
    `flex-1 text-center text-xs py-1.5 rounded-full ${active ? `bg-white font-medium ${color}` : "text-neutral-400"}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />

        <div className="flex gap-1 bg-neutral-100 rounded-full p-1 mb-3">
          <button className={tab(!isIncome, "text-red-500")} onClick={() => setKind("expense")}>지출</button>
          <button className={tab(isIncome, "text-[color:var(--accent)]")} onClick={() => setKind("income")}>수입</button>
        </div>

        <div className="flex items-center justify-between px-3.5 py-2.5 bg-white border border-neutral-200 rounded-xl mb-3 text-sm">
          <span className="text-neutral-500">날짜</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="text-right outline-none" />
        </div>

        <input ref={inputRef} value={text} onChange={(e) => { setText(e.target.value); setOverride(null); }}
          placeholder={isIncome ? "급여 300만" : "스벅 5천"}
          className="w-full px-3.5 py-3 border border-[color:var(--accent)] rounded-xl text-[15px] outline-none mb-3.5" />

        <div className="text-center mb-3.5">
          <p className="text-[11px] text-neutral-400">인식된 금액</p>
          <p className="text-3xl font-medium">{(parsed.amount ?? 0).toLocaleString()}<span className="text-base text-neutral-500">원</span></p>
        </div>

        {!isIncome && (
          <>
            <div className="flex gap-2 justify-center flex-wrap mb-4">
              {categories.map((c) => (
                <button key={c.id} onClick={() => setOverride(c.name)}
                  className={`text-xs rounded-full px-3 py-1.5 border ${category === c.name ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-600"}`}>
                  {c.name}
                </button>
              ))}
            </div>
            {cards.length > 0 && (
              <div className="flex gap-2 justify-center flex-wrap mb-4">
                {cards.map((c) => (
                  <button key={c.id} onClick={() => setCardId(c.id)}
                    className={`text-xs rounded-full px-3 py-1.5 border flex items-center gap-1 ${cardId === c.id ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-600"}`}>
                    <i className="ti ti-credit-card text-sm" aria-hidden="true" />{c.name}
                  </button>
                ))}
              </div>
            )}
            <div className="flex gap-2 justify-center flex-wrap mb-1">
              <button onClick={() => setIncludesMe((v) => !v)}
                className={`text-xs rounded-full px-3 py-1.5 border ${includesMe ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-600"}`}>나</button>
              {members.map((mm) => {
                const on = participantIds.includes(mm.id!);
                return (
                  <button key={mm.id} onClick={() => setParticipantIds((ids) => on ? ids.filter((x) => x !== mm.id) : [...ids, mm.id!])}
                    className={`text-xs rounded-full px-3 py-1.5 border ${on ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-600"}`}>{mm.name}</button>
                );
              })}
            </div>
            {members.length > 0 && <p className="text-[10px] text-neutral-400 text-center mb-3">함께 쓴 사람을 모두 선택</p>}
          </>
        )}

        <button onClick={save} disabled={!parsed.amount}
          className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium mt-1">
          <i className="ti ti-check text-lg" aria-hidden="true" /> 저장
        </button>
      </div>
    </div>
  );
}
