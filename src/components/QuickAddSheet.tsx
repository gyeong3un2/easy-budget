import { useEffect, useMemo, useRef, useState } from "react";
import BottomSheet from "./BottomSheet";
import { parseExpense } from "../lib/parser";
import { categorize } from "../lib/categorizer";
import { detectIncome } from "../lib/incomeDetect";
import { addTransaction, getRules, getIncomeKeywords, getCurrentLedgerId, getDefaultCard, registerInstallment, addCategory } from "../lib/api";
import { useCategories, useLedgers } from "../hooks/useLiveData";
import { useSubmit } from "../hooks/useSubmit";
import { uuid } from "../lib/uid";
import { useTxFormMeta } from "../hooks/useTxFormMeta";
import { CategoryRule, IncomeKeyword, TxKind } from "../types";
import { catHex } from "../lib/categoryColor";
import ChipSelect from "./ChipSelect";
import CategoryEditSheet, { ICON_CHOICES } from "./CategoryEditSheet";

const today = () => new Date().toISOString().slice(0, 10);
type Field = "cat" | "card" | "who" | null;

export default function QuickAddSheet({ onClose, initialDate, initialText, initialLedgerId }: { onClose: () => void; initialDate?: string; initialText?: string; initialLedgerId?: string }) {
  const categories = useCategories();
  const ledgers = useLedgers();
  const [kind, setKind] = useState<TxKind>("expense");
  const [kindTouched, setKindTouched] = useState(false);
  const [text, setText] = useState(initialText ?? "");
  const [ledgerId, setLedgerId] = useState<string | undefined>(initialLedgerId ?? getCurrentLedgerId() ?? undefined);
  const { cards, members, myMemberId } = useTxFormMeta(ledgerId);
  const [date, setDate] = useState(initialDate ?? today());
  const [rules, setRules] = useState<CategoryRule[]>([]);
  const [incomeKws, setIncomeKws] = useState<IncomeKeyword[]>([]);
  const [override, setOverride] = useState<string | null>(null);
  const [cardId, setCardId] = useState<string | undefined>();
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [open, setOpen] = useState<Field>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [installmentOn, setInstallmentOn] = useState(false);
  const [months, setMonths] = useState(3);
  const [catAdd, setCatAdd] = useState(false);
  const [saveId] = useState(uuid); // 시트를 연 1회 = 등록 1건. 재시도에도 같은 id를 쓴다.
  const { busy, error, run } = useSubmit();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  useEffect(() => {
    if (ledgerId) {
      getRules(ledgerId).then(setRules);
      getIncomeKeywords(ledgerId).then(setIncomeKws);
      getDefaultCard(ledgerId).then((c) => setCardId(c?.id));
    }
  }, [ledgerId]);

  useEffect(() => { if (myMemberId) setParticipantIds([myMemberId]); }, [myMemberId]);

  const parsed = useMemo(() => parseExpense(text), [text]);
  const autoCategory = useMemo(() => categorize(parsed.description, rules), [parsed.description, rules]);
  const category = override ?? autoCategory;
  const isIncome = kind === "income";
  const hasAmount = parsed.amount != null && parsed.amount > 0;
  const catObj = categories.find((c) => c.name === category);
  const cardName = cards.find((c) => c.id === cardId)?.name;
  const whoLabel = participantIds.map((id) => members.find((m) => m.id === id)?.nickname || (id === myMemberId ? "나" : "")).filter(Boolean).join("·");

  // 자동 수입 감지: 사용자가 칩을 직접 만지기 전까지만 설명 기반으로 종류를 정한다.
  useEffect(() => {
    if (kindTouched) return;
    setKind(detectIncome(parsed.description, incomeKws) ? "income" : "expense");
  }, [parsed.description, incomeKws, kindTouched]);

  // 파싱이 안 되면 미리보기/상세를 접는다.
  useEffect(() => { if (!hasAmount) setShowDetail(false); }, [hasAmount]);

  const toggleKind = () => { setKind((k) => (k === "expense" ? "income" : "expense")); setKindTouched(true); setOpen(null); };

  async function save() {
    if (parsed.amount == null || parsed.amount <= 0) return;
    if (!ledgerId) return;
    if (!isIncome && installmentOn && months >= 2) {
      await registerInstallment({ id: saveId, ledgerId, name: parsed.description, total: parsed.amount, months, startDate: date, category, cardId });
      onClose();
      return;
    }
    await addTransaction({
      id: saveId,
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
  const kindChipCls = isIncome
    ? "text-[color:var(--good)] border-[color:var(--good)] bg-[color:color-mix(in_srgb,var(--good)_12%,transparent)]"
    : "text-[color:var(--up)] border-[color:var(--up)] bg-[color:color-mix(in_srgb,var(--up)_12%,transparent)]";

  return (
    <>
    <BottomSheet onClose={onClose} footer={
      <>
        {/* 입력란·저장은 하단 고정: 키보드가 떠도 항상 보이고 잘리지 않는다 */}
        <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} ref={inputRef} value={text} onChange={(e) => { setText(e.target.value); setOverride(null); }}
          placeholder={isIncome ? "예: 급여 300만" : "예: 스타벅스 5000"}
          className="w-full px-4 py-3 bg-[color:var(--chip)] border border-[color:var(--line)] rounded-2xl text-[16px] outline-none focus:border-[color:var(--accent)]" />
        {error && <p role="alert" className="text-xs text-red-500 text-center mt-2">{error}</p>}
        <button onClick={() => run(save)} disabled={busy || !parsed.amount}
          className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-2xl py-3.5 text-[15px] font-bold mt-2.5 shadow-[0_10px_20px_-8px_var(--accent)]">
          {!isIncome && installmentOn ? `${months}개월 할부 등록` : "저장"}
        </button>
      </>
    }>
      {ledgers.length > 1 && (
        <div className="mb-3">
          <ChipSelect options={ledgers.map((l) => ({ id: l.id!, label: l.name, icon: "book" }))}
            isActive={(id) => id === ledgerId} onPick={setLedgerId} />
        </div>
      )}

      {/* 파싱되면 입력창 위에 한 줄 미리보기: 칩=종류 토글, 나머지=상세 펼침 */}
      {hasAmount && (
        <>
          <div className="flex items-center gap-2 rounded-2xl border border-[color:var(--line)] bg-[color:color-mix(in_srgb,var(--chip)_45%,transparent)] px-3 py-2.5 anim-pop">
            <button onClick={toggleKind} className={`shrink-0 text-[11px] font-extrabold rounded-full border px-2.5 py-1 ${kindChipCls}`}>
              {isIncome ? "수입" : "지출"}
            </button>
            <button onClick={() => setShowDetail((v) => !v)} className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left">
              <span className="text-[13px] truncate">
                <b className="font-bold">{parsed.description || "내용"}</b>
                <span className="text-[color:var(--sub)]"> · {parsed.amount!.toLocaleString()}원{!isIncome && ` · ${category}`}</span>
              </span>
              <i className={`ti ti-chevron-${showDetail ? "up" : "down"} text-sm text-[color:var(--sub)] shrink-0`} aria-hidden="true" />
            </button>
          </div>

          {showDetail && (
            <div className="mt-1.5 rounded-2xl border border-[color:var(--line)] bg-[color:color-mix(in_srgb,var(--chip)_45%,transparent)] px-4 py-1.5 anim-pop">
              {!isIncome && (
                <>
                  <div className={rowCls}>
                    <span className={labelCls}>분류</span>
                    {pill("cat", <><span className="w-2.5 h-2.5 rounded-full" style={{ background: catHex(catObj?.color) }} />{category}</>)}
                  </div>
                  {open === "cat" && (
                    <div className="pb-2.5 space-y-2">
                      <ChipSelect options={categories.map((c) => ({ id: c.name, label: c.name }))}
                        isActive={(id) => id === category} onPick={(id) => { setOverride(id); setOpen(null); }} />
                      <button onClick={() => setCatAdd(true)}
                        className="w-full flex items-center justify-center gap-1 text-xs text-[color:var(--accent)] border border-dashed border-[color:color-mix(in_srgb,var(--accent)_55%,var(--line))] bg-[color:var(--bg-accent)] rounded-full py-1.5">
                        <i className="ti ti-plus text-[11px]" aria-hidden="true" /> 새 카테고리
                      </button>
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
        </>
      )}
    </BottomSheet>
    {catAdd && (
      <CategoryEditSheet title="카테고리 추가" initialName="" initialIcon={ICON_CHOICES[0]} initialColor="blue"
        onClose={() => setCatAdd(false)}
        onSave={async (name, icon, color) => {
          if (!ledgerId) return;
          await addCategory(ledgerId, name, icon, color);
          setOverride(name); setOpen(null); setCatAdd(false);
        }} />
    )}
    </>
  );
}
