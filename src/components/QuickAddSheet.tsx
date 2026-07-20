import { useEffect, useMemo, useRef, useState } from "react";
import { parseExpense } from "../lib/parser";
import { categorize } from "../lib/categorizer";
import { addTransaction, getRules, addUserRule, getCurrentLedgerId, listCards, getDefaultCard, listMembers } from "../lib/db";
import { DEFAULT_CATEGORIES } from "../lib/defaults";
import { CategoryRule, Card, PayerType } from "../types";

export default function QuickAddSheet({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState("");
  const [rules, setRules] = useState<CategoryRule[]>([]);
  const [override, setOverride] = useState<string | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [cardId, setCardId] = useState<number | undefined>(undefined);
  const [members, setMembers] = useState<{ id?: number; name: string }[]>([]);
  const [payerType, setPayerType] = useState<PayerType>("me");
  const [payerMemberId, setPayerMemberId] = useState<number | undefined>(undefined);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getRules().then(setRules);
    listCards().then(setCards);
    getDefaultCard().then((c) => setCardId(c?.id));
    getCurrentLedgerId().then((lid) => { if (lid != null) listMembers(lid).then(setMembers); });
    inputRef.current?.focus();
  }, []);

  const parsed = useMemo(() => parseExpense(text), [text]);
  const autoCategory = useMemo(
    () => categorize(parsed.description, rules), [parsed.description, rules],
  );
  const category = override ?? autoCategory;

  async function save() {
    if (parsed.amount == null || parsed.amount <= 0) return;
    if (override && parsed.description) await addUserRule(parsed.description, override);
    const ledgerId = await getCurrentLedgerId();
    if (ledgerId == null) return;
    await addTransaction({
      ledgerId,
      amount: parsed.amount,
      description: parsed.description,
      category,
      rawText: text,
      date: new Date().toISOString().slice(0, 10),
      createdAt: Date.now(),
      payerType,
      payerMemberId: payerType === "member" ? payerMemberId : undefined,
      cardId,
      settlement: cards.find((c) => c.id === cardId)?.type === "credit" ? "pending" : undefined,
    });
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        <p className="text-sm font-medium mb-2.5">지출 입력</p>
        <input ref={inputRef} value={text} onChange={(e) => { setText(e.target.value); setOverride(null); }}
          placeholder="스벅 5천"
          className="w-full px-3.5 py-3 border border-[color:var(--accent)] rounded-xl text-[15px] outline-none mb-3.5" />
        <div className="text-center mb-3.5">
          <p className="text-[11px] text-neutral-400">인식된 금액</p>
          <p className="text-3xl font-medium">{(parsed.amount ?? 0).toLocaleString()}<span className="text-base text-neutral-500">원</span></p>
        </div>
        <div className="flex gap-2 justify-center flex-wrap mb-4">
          {DEFAULT_CATEGORIES.map((c) => (
            <button key={c.name} onClick={() => setOverride(c.name)}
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
        <div className="flex gap-2 justify-center flex-wrap mb-4">
          <button onClick={() => setPayerType("me")}
            className={`text-xs rounded-full px-3 py-1.5 border ${payerType === "me" ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-600"}`}>나</button>
          <button onClick={() => setPayerType("shared")}
            className={`text-xs rounded-full px-3 py-1.5 border ${payerType === "shared" ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-600"}`}>공동</button>
          {members.map((mm) => (
            <button key={mm.id} onClick={() => { setPayerType("member"); setPayerMemberId(mm.id); }}
              className={`text-xs rounded-full px-3 py-1.5 border ${payerType === "member" && payerMemberId === mm.id ? "bg-[color:var(--bg-accent)] border-[color:var(--accent)] text-[color:var(--accent)]" : "border-neutral-200 text-neutral-600"}`}>{mm.name}</button>
          ))}
        </div>
        <button onClick={save} disabled={!parsed.amount}
          className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium">
          <i className="ti ti-check text-lg" aria-hidden="true" /> 저장
        </button>
      </div>
    </div>
  );
}
