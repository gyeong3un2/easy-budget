import { useState } from "react";
import BottomSheet from "./BottomSheet";
import CommaInput from "./CommaInput";

// 고정 수입 항목 추가/수정 시트 (이름 · 금액 · 입금일)
export default function IncomeSourceEditSheet({
  title,
  initialName,
  initialAmount,
  initialDay,
  onClose,
  onSave,
}: {
  title: string;
  initialName: string;
  initialAmount: number;
  initialDay: number;
  onClose: () => void;
  onSave: (name: string, amount: number, day: number) => void | Promise<void>;
}) {
  const [name, setName] = useState(initialName);
  const [amount, setAmount] = useState(initialAmount);
  const [day, setDay] = useState(initialDay);

  const valid = name.trim() && amount > 0 && day >= 1 && day <= 31;

  return (
    <BottomSheet onClose={onClose} footer={
      <button onClick={() => valid && onSave(name.trim(), amount, day)} disabled={!valid}
        className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium">
        <i className="ti ti-check text-lg" aria-hidden="true" /> 저장
      </button>
    }>
        <p className="text-[15px] font-medium mb-3">{title}</p>

        <label className="block text-[11px] text-[color:var(--sub)] mb-1">이름</label>
        <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 월급" autoFocus
          className="w-full px-3.5 py-2.5 border border-[color:var(--line)] rounded-xl text-sm outline-none mb-3" />

        <label className="block text-[11px] text-[color:var(--sub)] mb-1">금액</label>
        <CommaInput value={amount} onCommit={setAmount} placeholder="0"
          className="w-full px-3.5 py-2.5 border border-[color:var(--line)] rounded-xl text-sm text-right outline-none mb-3" />

        <label className="block text-[11px] text-[color:var(--sub)] mb-1">입금일</label>
        <div className="flex items-center gap-1.5 text-sm mb-4">
          매월
          <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} type="number" inputMode="numeric" min={1} max={31} value={day} onChange={(e) => setDay(Number(e.target.value) || 1)}
            className="w-14 text-right border border-[color:var(--line)] rounded px-2 py-1.5 outline-none" />
          일
        </div>
    </BottomSheet>
  );
}
