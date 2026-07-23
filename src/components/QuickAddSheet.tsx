import { useEffect, useMemo, useRef, useState } from "react";
import BottomSheet from "./BottomSheet";
import { parseExpense } from "../lib/parser";
import { categorize } from "../lib/categorizer";
import { addTransaction, getRules, getCurrentLedgerId, getDefaultCard, registerInstallment } from "../lib/api";
import { useCategories, useLedgers } from "../hooks/useLiveData";
import { useTxFormMeta } from "../hooks/useTxFormMeta";
import { CategoryRule, TxKind } from "../types";
import ChipSelect from "./ChipSelect";
import SlideToggle from "./SlideToggle";

const today = () => new Date().toISOString().slice(0, 10);

export default function QuickAddSheet({ onClose, initialDate, initialText, initialLedgerId }: { onClose: () => void; initialDate?: string; initialText?: string; initialLedgerId?: string }) {
  const categories = useCategories();
  const ledgers = useLedgers();
  const [kind, setKind] = useState<TxKind>("expense");
  const [text, setText] = useState(initialText ?? "");
  const [ledgerId, setLedgerId] = useState<string | undefined>(initialLedgerId ?? getCurrentLedgerId() ?? undefined);
  const { cards, members, myMemberId } = useTxFormMeta(ledgerId);
  const [date, setDate] = useState(initialDate ?? today());
  const [rules, setRules] = useState<CategoryRule[]>([]);
  const [override, setOverride] = useState<string | null>(null);
  const [cardId, setCardId] = useState<string | undefined>();
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [showDetail, setShowDetail] = useState(false);
  const [installmentOn, setInstallmentOn] = useState(false);
  const [months, setMonths] = useState(3);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  useEffect(() => {
    if (ledgerId) {
      getRules(ledgerId).then(setRules);
      getDefaultCard(ledgerId).then((c) => setCardId(c?.id));
    }
  }, [ledgerId]);

  // 멤버가 로드되면 '나'를 기본 참여자로 선택
  useEffect(() => {
    if (myMemberId) setParticipantIds([myMemberId]);
  }, [myMemberId]);

  const parsed = useMemo(() => parseExpense(text), [text]);
  const autoCategory = useMemo(() => categorize(parsed.description, rules), [parsed.description, rules]);
  const category = override ?? autoCategory;
  const isIncome = kind === "income";

  // 접힌 '상세'에 현재 선택값 요약을 보여줘 뭘 골랐는지 모른 채 저장하는 걸 방지
  const dateLabel = date === today() ? "오늘" : date.slice(5).replace("-", "/");
  const cardName = cards.find((c) => c.id === cardId)?.name;
  const whoLabel = participantIds.map((id) => members.find((m) => m.id === id)?.nickname).filter(Boolean).join("·");
  const detailSummary = (isIncome
    ? [dateLabel]
    : [dateLabel, cards.length ? (cardName ?? "카드 없음") : null, whoLabel || "참여자 없음"]
  ).filter(Boolean).join(" · ");

  async function save() {
    if (parsed.amount == null || parsed.amount <= 0) return;
    if (!ledgerId) return;
    if (!isIncome && installmentOn && months >= 2) {
      await registerInstallment({ ledgerId, name: parsed.description, total: parsed.amount, months, startDate: date, category, cardId });
      onClose();
      return;
    }
    await addTransaction({
      ledgerId,
      kind,
      amount: parsed.amount,
      description: parsed.description,
      category: isIncome ? "수입" : category,
      rawText: text,
      date,
      createdBy: myMemberId,
      participantMemberIds: isIncome ? [] : participantIds,
      cardId: isIncome ? undefined : cardId,
      settlement: !isIncome && cards.find((c) => c.id === cardId)?.type === "credit" ? "pending" : undefined,
    });
    onClose();
  }

  return (
    <BottomSheet onClose={onClose}>

        {ledgers.length > 1 && (
          <div className="mb-2.5">
            <ChipSelect options={ledgers.map((l) => ({ id: l.id!, label: l.name, icon: "book" }))}
              isActive={(id) => id === ledgerId} onPick={setLedgerId} />
          </div>
        )}

        <div className="mb-2.5">
          <SlideToggle value={kind} onChange={setKind}
            options={[{ key: "expense", label: "지출", activeText: "text-red-500" }, { key: "income", label: "수입", activeText: "text-[color:var(--accent)]" }]} />
        </div>

        <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} ref={inputRef} value={text} onChange={(e) => { setText(e.target.value); setOverride(null); }}
          placeholder={isIncome ? "급여 300만" : "스벅 5천"}
          className="w-full px-3.5 py-2.5 border border-[color:var(--accent)] rounded-xl text-[15px] outline-none mb-2" />

        <div className="text-center mb-2.5">
          <span className="text-2xl font-medium">{(parsed.amount ?? 0).toLocaleString()}</span>
          <span className="text-sm text-neutral-500">원</span>
        </div>

        {!isIncome && (
          <div className="mb-2.5">
            <ChipSelect options={categories.map((c) => ({ id: c.name, label: c.name }))}
              isActive={(id) => id === category} onPick={setOverride} />
          </div>
        )}

        {!isIncome && (
          <div className="flex items-center justify-between px-3.5 py-2 border border-neutral-200 rounded-xl mb-2.5">
            <span className="flex items-center gap-1.5 text-sm text-neutral-600"><i className="ti ti-calendar-repeat text-base" aria-hidden="true" /> 할부</span>
            <div className="flex items-center gap-2">
              {installmentOn && (
                <span className="flex items-center gap-1 text-xs text-neutral-500">
                  <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} type="number" inputMode="numeric" min={2} max={60} value={months} onChange={(e) => setMonths(Number(e.target.value) || 2)}
                    className="w-12 text-right border border-neutral-200 rounded px-1.5 py-1 outline-none" />개월
                  <span className="text-[color:var(--accent)] font-medium">· 월 {Math.round((parsed.amount ?? 0) / months).toLocaleString()}</span>
                </span>
              )}
              <button onClick={() => setInstallmentOn((v) => !v)}
                className={`w-10 h-5 rounded-full relative transition-colors ${installmentOn ? "bg-[color:var(--accent)]" : "bg-neutral-300"}`}>
                <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${installmentOn ? "right-0.5" : "left-0.5"}`} />
              </button>
            </div>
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
              <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} type="date" value={date} onChange={(e) => setDate(e.target.value)} className="text-right outline-none" />
            </div>
            {!isIncome && cards.length > 0 && (
              <div className="mb-2">
                <ChipSelect options={cards.map((c) => ({ id: c.id!, label: c.name, icon: "credit-card" }))}
                  isActive={(id) => id === cardId} onPick={setCardId} />
              </div>
            )}
            {!isIncome && (
              <ChipSelect options={members.map((m) => ({ id: m.id!, label: m.id === myMemberId ? "나" : m.nickname }))}
                isActive={(id) => participantIds.includes(id)}
                onPick={(id) => setParticipantIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))} />
            )}
          </div>
        )}

        <button onClick={save} disabled={!parsed.amount}
          className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium mt-1">
          <i className="ti ti-check text-lg" aria-hidden="true" /> {!isIncome && installmentOn ? `${months}개월 할부 등록` : "저장"}
        </button>
    </BottomSheet>
  );
}
