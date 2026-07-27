import { useState } from "react";
import BottomSheet from "./BottomSheet";
import CommaInput from "./CommaInput";

// 월 예산 금액 입력 시트. onSave(amount)로 이번 달 effectiveFrom upsert를 상위에서 처리.
export default function BudgetEditSheet({
  initial,
  onSave,
  onClose,
}: {
  initial: number;
  onSave: (amount: number) => void;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState(initial);
  return (
    <BottomSheet
      onClose={onClose}
      footer={
        <button
          disabled={amount <= 0}
          onClick={() => onSave(amount)}
          className="w-full rounded-xl bg-[color:var(--accent)] text-white py-3.5 text-sm font-semibold disabled:opacity-40"
        >
          저장
        </button>
      }
    >
      <p className="text-[15px] font-bold mb-1">이번 달 예산</p>
      <p className="text-[12px] text-[color:var(--sub)] mb-4">이번 달부터 적용돼요. 이전 달 예산은 그대로 유지됩니다.</p>
      <div className="flex items-center gap-1 border-b border-[color:var(--line)] pb-2">
        <CommaInput value={amount} onCommit={setAmount} placeholder="0" className="flex-1 text-[22px] font-bold outline-none bg-transparent" />
        <span className="text-[15px] text-[color:var(--sub)] font-semibold">원</span>
      </div>
    </BottomSheet>
  );
}
