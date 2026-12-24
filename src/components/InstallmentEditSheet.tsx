import { useState } from "react";
import BottomSheet from "./BottomSheet";
import CommaInput from "./CommaInput";
import ChipSelect from "./ChipSelect";
import { useCategories, useCards } from "../hooks/useLiveData";
import { useSubmit } from "../hooks/useSubmit";
import { EditScope, InstallmentForm, installmentChargeDate, installmentTotal, planInstallmentEdit } from "../lib/installments";
import { Installment, Transaction } from "../types";

const today = () => new Date().toISOString().slice(0, 10);

// 할부 등록/수정 시트 (이름 · 총액 · 개월 · 첫 결제일 · 카테고리)
export default function InstallmentEditSheet({ title = "할부 추가", editing, onClose, onSave, onStop, onDeleteAll }: {
  title?: string;
  editing?: { inst: Installment; records: Transaction[] }; // 수정이면 원본과 기록된 회차
  onClose: () => void;
  onSave: (f: InstallmentForm, opts: { amountTouched: boolean; amountScope: EditScope; cardScope: EditScope }) => Promise<void>;
  onStop?: () => Promise<void>;      // 앞으로만 중단
  onDeleteAll?: () => Promise<void>; // 기록까지 전부 삭제
}) {
  const categories = useCategories();
  const cards = useCards();
  const { busy, error, run } = useSubmit();
  const initial = editing?.inst;
  const initialTotal = editing ? installmentTotal(editing.inst, editing.records) : 0;
  const [name, setName] = useState(initial?.name ?? "");
  const [total, setTotal] = useState(initialTotal);
  const [months, setMonths] = useState(initial?.months ?? 3);
  const [startDate, setStartDate] = useState(initial?.startDate ?? today());
  const [category, setCategory] = useState(initial?.category ?? "");
  const [cardId, setCardId] = useState<string | undefined>(initial?.cardId ?? undefined);
  const [amountScope, setAmountScope] = useState<EditScope>("remaining");
  const [cardScope, setCardScope] = useState<EditScope>("remaining");
  const cat = category || categories[0]?.name || "기타";
  const form: InstallmentForm = { name: name.trim(), total, months, startDate, category: cat, cardId };
  const opts = { amountTouched: total !== initialTotal, amountScope, cardScope };
  const plan = editing ? planInstallmentEdit(editing.inst, editing.records, form, opts) : undefined;
  const valid = name.trim() && total > 0 && months >= 2 && !!startDate && !plan?.error;
  const monthly = plan?.monthly ?? Math.round(total / months);
  // 기록된 회차가 있을 때만 범위를 묻는다. 개월 수가 바뀌면 금액은 항상 지난 기록까지 바뀐다.
  const askAmount = !!plan && plan.recordedCount > 0 && plan.amountChanged && !plan.monthsChanged;
  const askCard = !!plan && plan.recordedCount > 0 && plan.cardChanged;
  const scopePicker = (label: string, value: EditScope, onPick: (s: EditScope) => void) => (
    <div className="mb-3">
      <label className="block text-[11px] text-[color:var(--sub)] mb-1">{label}</label>
      {plan!.remaining === 0
        ? <p className="text-xs text-center text-[color:var(--sub)]">남은 회차가 없어 지난 기록이 바뀌어요.</p>
        : <ChipSelect options={[{ id: "remaining", label: "남은 회차만" }, { id: "all", label: "지난 기록까지" }]}
            isActive={(id) => id === value} onPick={(id) => onPick(id as EditScope)} />}
    </div>
  );
  const endLabel = installmentChargeDate(startDate, months).slice(0, 7);

  return (
    <BottomSheet onClose={onClose} footer={
      <>
        {/* 저장 전에 반드시 보이도록 고정 영역에서 묻는다 */}
        {askAmount && scopePicker("금액 변경 범위", amountScope, setAmountScope)}
        {askCard && scopePicker("카드 변경 범위", cardScope, setCardScope)}
        {(error || plan?.error) && <p role="alert" className="text-xs text-red-500 text-center mb-2">{error || plan?.error}</p>}
        <button onClick={() => { if (valid) run(() => onSave(form, opts)); }} disabled={busy || !valid}
          className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium">
          <i className="ti ti-check text-lg" aria-hidden="true" /> 저장
        </button>
        {onStop && onDeleteAll && (
          <div className="flex mt-1">
            <button onClick={() => run(onStop)} disabled={busy} className="flex-1 text-center text-sm text-red-500 disabled:opacity-40 py-3">앞으로만 중단</button>
            <button onClick={() => run(onDeleteAll)} disabled={busy} className="flex-1 text-center text-sm text-red-500 disabled:opacity-40 py-3">기록까지 전부 삭제</button>
          </div>
        )}
      </>
    }>
        <p className="text-[15px] font-medium mb-3">{title}</p>

        <label className="block text-[11px] text-[color:var(--sub)] mb-1">이름</label>
        <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 아이폰15" autoFocus
          className="w-full px-3.5 py-2.5 border border-[color:var(--line)] rounded-xl text-sm outline-none mb-3" />

        <div className="flex gap-2 mb-3">
          <div className="flex-1">
            <label className="block text-[11px] text-[color:var(--sub)] mb-1">총액</label>
            <CommaInput value={total} onCommit={setTotal} placeholder="0"
              className="w-full px-3.5 py-2.5 border border-[color:var(--line)] rounded-xl text-sm outline-none" />
          </div>
          <div className="w-24">
            <label className="block text-[11px] text-[color:var(--sub)] mb-1">개월</label>
            <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} type="number" inputMode="numeric" min={2} max={60} value={months} onChange={(e) => setMonths(Number(e.target.value) || 2)}
              className="w-full px-3 py-2.5 border border-[color:var(--line)] rounded-xl text-sm text-right outline-none" />
          </div>
        </div>

        <label className="block text-[11px] text-[color:var(--sub)] mb-1">첫 결제일</label>
        <div className="flex items-center px-3.5 py-2 border border-[color:var(--line)] rounded-xl mb-3 text-sm">
          <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full outline-none bg-transparent" />
        </div>

        {categories.length > 0 && (
          <>
            <label className="block text-[11px] text-[color:var(--sub)] mb-1">분류</label>
            <div className="mb-3">
              <ChipSelect options={categories.map((c) => ({ id: c.name, label: c.name }))}
                isActive={(id) => id === cat} onPick={setCategory} />
            </div>
          </>
        )}

        {cards.length > 0 && (
          <>
            <label className="block text-[11px] text-[color:var(--sub)] mb-1">자동이체 출금처</label>
            <div className="mb-3">
              <ChipSelect options={cards.map((c) => ({ id: c.id!, label: c.name, icon: "credit-card" }))}
                isActive={(id) => id === cardId} onPick={(id) => setCardId((cur) => (cur === id ? undefined : id))} />
            </div>
          </>
        )}

        <div className="bg-[color:var(--bg-accent)] rounded-xl p-2.5 text-center text-[12px] text-[color:var(--accent)] mb-3">
          월 {monthly.toLocaleString()}원 · {endLabel} 종료
        </div>
    </BottomSheet>
  );
}
