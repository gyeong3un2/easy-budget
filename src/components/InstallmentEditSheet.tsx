import { useState } from "react";
import BottomSheet from "./BottomSheet";
import CommaInput from "./CommaInput";
import ChipSelect from "./ChipSelect";
import { useCategories, useCards } from "../hooks/useLiveData";
import { installmentChargeDate } from "../lib/installments";

const today = () => new Date().toISOString().slice(0, 10);

// 할부 등록/수정 시트 (이름 · 총액 · 개월 · 첫 결제일 · 카테고리)
export default function InstallmentEditSheet({ title = "할부 추가", initial, onClose, onSave, onDelete }: {
  title?: string;
  initial?: { name: string; total: number; months: number; startDate: string; category: string; cardId?: string };
  onClose: () => void;
  onSave: (f: { name: string; total: number; months: number; startDate: string; category: string; cardId?: string }) => void | Promise<void>;
  onDelete?: () => void;
}) {
  const categories = useCategories();
  const cards = useCards();
  const [name, setName] = useState(initial?.name ?? "");
  const [total, setTotal] = useState(initial?.total ?? 0);
  const [months, setMonths] = useState(initial?.months ?? 3);
  const [startDate, setStartDate] = useState(initial?.startDate ?? today());
  const [category, setCategory] = useState(initial?.category ?? "");
  const [cardId, setCardId] = useState<string | undefined>(initial?.cardId);
  const cat = category || categories[0]?.name || "기타";
  const valid = name.trim() && total > 0 && months >= 2;
  const monthly = months >= 1 ? Math.round(total / months) : 0;
  const endLabel = installmentChargeDate(startDate, months).slice(0, 7);

  return (
    <BottomSheet onClose={onClose} footer={
      <>
        <button onClick={() => { if (valid) onSave({ name: name.trim(), total, months, startDate, category: cat, cardId }); }} disabled={!valid}
          className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium">
          <i className="ti ti-check text-lg" aria-hidden="true" /> 저장
        </button>
        {onDelete && (
          <button onClick={onDelete} className="w-full text-center text-sm text-red-500 py-3 mt-1">할부 취소</button>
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
