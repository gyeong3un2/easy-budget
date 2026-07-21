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
  const [showDetail, setShowDetail] = useState(!!editTx);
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

  // 접힌 '상세'에 현재 선택값 요약을 보여줘 뭘 골랐는지 모른 채 저장하는 걸 방지
  const dateLabel = date === today() ? "오늘" : date.slice(5).replace("-", "/");
  const cardName = cards.find((c) => c.id === cardId)?.name;
  const whoLabel = [includesMe ? "나" : null, ...participantIds.map((id) => members.find((m) => m.id === id)?.name)].filter(Boolean).join("·");
  const detailSummary = (isIncome
    ? [dateLabel]
    : [dateLabel, cards.length ? (cardName ?? "카드 없음") : null, whoLabel || "참여자 없음"]
  ).filter(Boolean).join(" · ");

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

        <div className="flex gap-1 bg-neutral-100 rounded-full p-1 mb-2.5">
          <button className={tab(!isIncome, "text-red-500")} onClick={() => setKind("expense")}>지출</button>
          <button className={tab(isIncome, "text-[color:var(--accent)]")} onClick={() => setKind("income")}>수입</button>
        </div>

        <input ref={inputRef} value={text} onChange={(e) => { setText(e.target.value); setOverride(null); }}
          placeholder={isIncome ? "급여 300만" : "스벅 5천"}
          className="w-full px-3.5 py-2.5 border border-[color:var(--accent)] rounded-xl text-[15px] outline-none mb-2" />

        <div className="text-center mb-2.5">
          <span className="text-2xl font-medium">{(parsed.amount ?? 0).toLocaleString()}</span>
          <span className="text-sm text-neutral-500">원</span>
        </div>

        {!isIncome && (
          <div className="flex gap-1.5 justify-center flex-wrap mb-2.5">
            {categories.map((c) => (
              <button key={c.id} onClick={() => setOverride(c.name)}
                className={`text-xs rounded-full px-2.5 py-1 border ${category === c.name ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-600"}`}>
                {c.name}
              </button>
            ))}
          </div>
        )}

        <button onClick={() => setShowDetail((v) => !v)}
          className="w-full flex items-center justify-center gap-1 text-xs py-1.5 mb-1 min-w-0">
          <span className="text-neutral-400 shrink-0">상세</span>
          {!showDetail && <span className="text-neutral-500 truncate">· {detailSummary}</span>}
          <i className={`ti ti-chevron-${showDetail ? "up" : "down"} text-sm text-neutral-400 shrink-0`} aria-hidden="true" />
        </button>

        {showDetail && (
          <div className="mb-2">
            <div className="flex items-center justify-between px-3.5 py-2 bg-white border border-neutral-200 rounded-xl mb-2 text-sm">
              <span className="text-neutral-500">날짜</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="text-right outline-none" />
            </div>
            {!isIncome && cards.length > 0 && (
              <div className="flex gap-1.5 justify-center flex-wrap mb-2">
                {cards.map((c) => (
                  <button key={c.id} onClick={() => setCardId(c.id)}
                    className={`text-xs rounded-full px-2.5 py-1 border flex items-center gap-1 ${cardId === c.id ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-600"}`}>
                    <i className="ti ti-credit-card text-sm" aria-hidden="true" />{c.name}
                  </button>
                ))}
              </div>
            )}
            {!isIncome && (
              <div className="flex gap-1.5 justify-center flex-wrap">
                <button onClick={() => setIncludesMe((v) => !v)}
                  className={`text-xs rounded-full px-2.5 py-1 border ${includesMe ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-600"}`}>나</button>
                {members.map((mm) => {
                  const on = participantIds.includes(mm.id!);
                  return (
                    <button key={mm.id} onClick={() => setParticipantIds((ids) => on ? ids.filter((x) => x !== mm.id) : [...ids, mm.id!])}
                      className={`text-xs rounded-full px-2.5 py-1 border ${on ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-600"}`}>{mm.name}</button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <button onClick={save} disabled={!parsed.amount}
          className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium mt-1">
          <i className="ti ti-check text-lg" aria-hidden="true" /> 저장
        </button>
      </div>
    </div>
  );
}
