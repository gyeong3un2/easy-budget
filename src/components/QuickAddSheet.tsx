import { useEffect, useMemo, useRef, useState } from "react";
import BottomSheet from "./BottomSheet";
import { parseExpense } from "../lib/parser";
import { categorize } from "../lib/categorizer";
import { addTransaction, getRules, getCurrentLedgerId, getDefaultCard, registerInstallment } from "../lib/api";
import { useCategories, useLedgers } from "../hooks/useLiveData";
import { useTxFormMeta } from "../hooks/useTxFormMeta";
import { CategoryRule, TxKind } from "../types";
import { catHex } from "../lib/categoryColor";
import ChipSelect from "./ChipSelect";
import SlideToggle from "./SlideToggle";

const today = () => new Date().toISOString().slice(0, 10);
type Field = "cat" | "card" | "who" | null;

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
  const [open, setOpen] = useState<Field>(null);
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

  useEffect(() => { if (myMemberId) setParticipantIds([myMemberId]); }, [myMemberId]);

  const parsed = useMemo(() => parseExpense(text), [text]);
  const autoCategory = useMemo(() => categorize(parsed.description, rules), [parsed.description, rules]);
  const category = override ?? autoCategory;
  const isIncome = kind === "income";
  const catObj = categories.find((c) => c.name === category);
  const cardName = cards.find((c) => c.id === cardId)?.name;
  const whoLabel = participantIds.map((id) => members.find((m) => m.id === id)?.nickname || (id === myMemberId ? "나" : "")).filter(Boolean).join("·");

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

  const rowCls = "flex items-center justify-between gap-3 py-2.5 border-t border-[color:var(--line)] first:border-t-0 min-h-[46px]";
  const labelCls = "text-[12.5px] text-[color:var(--sub)] shrink-0";
  const pill = (fld: Exclude<Field, null>, node: React.ReactNode) => (
    <button onClick={() => setOpen(open === fld ? null : fld)}
      className={`inline-flex items-center gap-1.5 text-[13px] font-semibold rounded-full border px-3 py-1.5 ${open === fld ? "border-[color:var(--accent)] text-[color:var(--accent)]" : "border-[color:var(--line)] bg-[color:var(--card)]"}`}>
      {node}<i className="ti ti-chevron-down text-xs text-[color:var(--sub)]" aria-hidden="true" />
    </button>
  );

  return (
    <BottomSheet onClose={onClose}>
      {ledgers.length > 1 && (
        <div className="mb-3">
          <ChipSelect options={ledgers.map((l) => ({ id: l.id!, label: l.name, icon: "book" }))}
            isActive={(id) => id === ledgerId} onPick={setLedgerId} />
        </div>
      )}

      {/* 정보 카드: 입력이 있을 때만 위쪽에 뜬다. 값은 눌러서 바로 수정 */}
      {text.trim() && (
      <div className="rounded-2xl border border-[color:var(--line)] bg-[color:color-mix(in_srgb,var(--chip)_45%,transparent)] px-4 py-1.5">
        <div className="py-1">
          <SlideToggle value={kind} onChange={(k) => { setKind(k); setOpen(null); }}
            options={[{ key: "expense", label: "지출", activeText: "text-[color:var(--up)]" }, { key: "income", label: "수입", activeText: "text-[color:var(--good)]" }]} />
        </div>

        <div className={rowCls}>
          <span className={labelCls}>내용</span>
          {parsed.description
            ? <b className="text-[14.5px] font-bold truncate">{parsed.description}</b>
            : <span className="text-[13px] text-[color:var(--faint)]">입력하면 채워져요</span>}
        </div>

        <div className={rowCls}>
          <span className={labelCls}>금액</span>
          {parsed.amount
            ? <b className="text-[14.5px] font-bold tabular-nums"><span>{parsed.amount.toLocaleString()}</span><span className="font-medium text-[color:var(--sub)]">원</span></b>
            : <span className="text-[13px] text-[color:var(--faint)]">금액을 적어주세요</span>}
        </div>

        {!isIncome && (
          <>
            <div className={rowCls}>
              <span className={labelCls}>분류</span>
              {pill("cat", <><span className="w-2.5 h-2.5 rounded-full" style={{ background: catHex(catObj?.color) }} />{category}</>)}
            </div>
            {open === "cat" && (
              <div className="pb-2.5">
                <ChipSelect options={categories.map((c) => ({ id: c.name, label: c.name }))}
                  isActive={(id) => id === category} onPick={(id) => { setOverride(id); setOpen(null); }} />
              </div>
            )}

            {cards.length > 0 && (
              <>
                <div className={rowCls}>
                  <span className={labelCls}>결제</span>
                  {pill("card", <>{cardName ?? "선택"}</>)}
                </div>
                {open === "card" && (
                  <div className="pb-2.5 anim-pop">
                    <ChipSelect options={cards.map((c) => ({ id: c.id!, label: c.name, icon: "credit-card" }))}
                      isActive={(id) => id === cardId} onPick={(id) => { setCardId(id); setOpen(null); }} />
                  </div>
                )}
              </>
            )}

            {members.length > 0 && (
              <>
                <div className={rowCls}>
                  <span className={labelCls}>함께한 사람</span>
                  {pill("who", <>{whoLabel || "없음"}</>)}
                </div>
                {open === "who" && (
                  <div className="pb-2.5 anim-pop">
                    <ChipSelect options={members.map((m) => ({ id: m.id!, label: m.id === myMemberId ? "나" : m.nickname }))}
                      isActive={(id) => participantIds.includes(id)}
                      onPick={(id) => setParticipantIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))} />
                  </div>
                )}
              </>
            )}

          </>
        )}

        <button onClick={() => setShowDetail((v) => !v)}
          className="w-full flex items-center justify-center gap-1 text-[12px] text-[color:var(--sub)] py-2 border-t border-[color:var(--line)]">
          상세 <i className={`ti ti-chevron-${showDetail ? "up" : "down"} text-sm`} aria-hidden="true" />
        </button>
        {showDetail && (
          <div className="anim-pop">
            <div className={rowCls}>
              <span className={labelCls}>날짜</span>
              <input autoComplete="off" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="text-right outline-none text-[13.5px] font-semibold bg-transparent" />
            </div>
            {!isIncome && (
              <div className={rowCls}>
                <span className={labelCls}>할부</span>
                <div className="flex items-center gap-2">
                  {installmentOn && (
                    <span className="flex items-center gap-1 text-xs text-[color:var(--sub)]">
                      <input autoComplete="off" type="number" inputMode="numeric" min={2} max={60} value={months} onChange={(e) => setMonths(Number(e.target.value) || 2)}
                        className="w-11 text-right border border-[color:var(--line)] rounded px-1.5 py-1 outline-none bg-[color:var(--card)]" />개월
                      <span className="text-[color:var(--accent)] font-semibold">· 월 {Math.round((parsed.amount ?? 0) / months).toLocaleString()}</span>
                    </span>
                  )}
                  <button onClick={() => setInstallmentOn((v) => !v)}
                    className={`w-10 h-5 rounded-full relative transition-colors ${installmentOn ? "bg-[color:var(--accent)]" : "bg-neutral-300"}`}>
                    <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${installmentOn ? "right-0.5" : "left-0.5"}`} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {/* 입력란: 카드 아래에 고정 */}
      <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} ref={inputRef} value={text} onChange={(e) => { setText(e.target.value); setOverride(null); }}
        placeholder={isIncome ? "예: 급여 300만" : "예: 스타벅스 5000"}
        className="w-full px-4 py-3 mt-3 bg-[color:var(--chip)] border border-[color:var(--line)] rounded-2xl text-[16px] outline-none focus:border-[color:var(--accent)]" />

      <button onClick={save} disabled={!parsed.amount}
        className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-2xl py-3.5 text-[15px] font-bold mt-3 shadow-[0_10px_20px_-8px_var(--accent)]">
        {!isIncome && installmentOn ? `${months}개월 할부 등록` : "저장"}
      </button>
    </BottomSheet>
  );
}
