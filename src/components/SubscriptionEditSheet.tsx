import { useState } from "react";
import BottomSheet from "./BottomSheet";
import CommaInput from "./CommaInput";
import ChipSelect from "./ChipSelect";
import { useCards, useCategories } from "../hooks/useLiveData";

const pad = (n: number) => String(n).padStart(2, "0");
type Mode = "monthly" | "yearly" | "custom";
const MODES: { key: Mode; label: string }[] = [
  { key: "monthly", label: "매월" },
  { key: "yearly", label: "매년" },
  { key: "custom", label: "직접" },
];

// 고정 지출 항목 추가/수정 시트 (이름 · 금액 · 주기 · 기준 결제일)
export default function SubscriptionEditSheet({
  title, initialName, initialAmount, initialIntervalMonths, initialStartDate, initialCardId, initialCategory, onClose, onSave, onDelete,
}: {
  title: string;
  initialName: string;
  initialAmount: number;
  initialIntervalMonths: number;
  initialStartDate: string;
  initialCardId?: string;
  initialCategory?: string;
  onClose: () => void;
  onSave: (name: string, amount: number, intervalMonths: number, startDate: string, cardId: string | undefined, category: string) => void | Promise<void>;
  onDelete?: () => void;
}) {
  const cards = useCards();
  const categories = useCategories();
  const [cardId, setCardId] = useState<string | undefined>(initialCardId);
  const [category, setCategory] = useState(initialCategory ?? "");
  const cat = category || categories[0]?.name || "기타";
  const now = new Date();
  const curY = now.getFullYear();
  const curM = now.getMonth() + 1;
  const [, sm, sd] = initialStartDate.split("-").map(Number);

  const initMode: Mode = initialIntervalMonths === 1 ? "monthly" : initialIntervalMonths === 12 ? "yearly" : "custom";
  const [name, setName] = useState(initialName);
  const [amount, setAmount] = useState(initialAmount);
  const [mode, setMode] = useState<Mode>(initMode);
  const [day, setDay] = useState(sd || 1);
  const [month, setMonth] = useState(initMode === "yearly" ? (sm || 1) : curM);
  const [intervalN, setIntervalN] = useState(initMode === "custom" ? initialIntervalMonths : 2);
  const [customDate, setCustomDate] = useState(initMode === "custom" ? initialStartDate : `${curY}-${pad(curM)}-${pad(sd || 1)}`);

  function compute(): { intervalMonths: number; startDate: string } {
    if (mode === "monthly") return { intervalMonths: 1, startDate: `${curY}-${pad(curM)}-${pad(day)}` };
    if (mode === "yearly") return { intervalMonths: 12, startDate: `${curY}-${pad(month)}-${pad(day)}` };
    return { intervalMonths: intervalN, startDate: customDate };
  }

  const valid =
    !!name.trim() && amount > 0 &&
    (mode === "monthly" ? day >= 1 && day <= 31
      : mode === "yearly" ? month >= 1 && month <= 12 && day >= 1 && day <= 31
      : intervalN >= 2 && /^\d{4}-\d{2}-\d{2}$/.test(customDate));

  const modeIdx = MODES.findIndex((x) => x.key === mode);

  return (
    <BottomSheet onClose={onClose} footer={
      <>
        <button onClick={() => { if (valid) { const c = compute(); onSave(name.trim(), amount, c.intervalMonths, c.startDate, cardId, cat); } }} disabled={!valid}
          className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium">
          <i className="ti ti-check text-lg" aria-hidden="true" /> 저장
        </button>
        {onDelete && (
          <button onClick={onDelete} className="w-full text-center text-sm text-red-500 py-3 mt-1">삭제</button>
        )}
      </>
    }>
        <p className="text-[15px] font-medium mb-3">{title}</p>

        <label className="block text-[11px] text-[color:var(--sub)] mb-1">이름</label>
        <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 넷플릭스, 월세, 용돈" autoFocus
          className="w-full px-3.5 py-2.5 border border-[color:var(--line)] rounded-xl text-sm outline-none mb-3" />

        <label className="block text-[11px] text-[color:var(--sub)] mb-1">금액</label>
        <CommaInput value={amount} onCommit={setAmount} placeholder="0"
          className="w-full px-3.5 py-2.5 border border-[color:var(--line)] rounded-xl text-sm outline-none mb-3" />

        <label className="block text-[11px] text-[color:var(--sub)] mb-1">주기</label>
        <div className="relative flex bg-[color:var(--chip)] rounded-xl p-1 mb-3">
          <div
            className="absolute rounded-lg bg-[color:var(--card)] border border-[color:var(--accent)] transition-transform duration-200 ease-out"
            style={{ top: 4, bottom: 4, left: 4, width: "calc((100% - 8px) / 3)", transform: `translateX(calc(${modeIdx} * 100%))` }}
            aria-hidden="true"
          />
          {MODES.map((x) => (
            <button key={x.key} type="button" onClick={() => setMode(x.key)}
              className={`relative z-10 flex-1 text-center text-xs py-1.5 transition-colors ${mode === x.key ? "font-medium text-[color:var(--accent)]" : "text-[color:var(--sub)]"}`}>
              {x.label}
            </button>
          ))}
        </div>

        {mode === "monthly" && (
          <div className="flex items-center gap-1.5 text-sm mb-4">
            매월
            <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} type="number" inputMode="numeric" min={1} max={31} value={day} onChange={(e) => setDay(Number(e.target.value) || 1)}
              className="w-14 text-right border border-[color:var(--line)] rounded px-2 py-1.5 outline-none" />
            일
          </div>
        )}
        {mode === "yearly" && (
          <div className="flex items-center gap-1.5 text-sm mb-4 flex-wrap">
            매년
            <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} type="number" inputMode="numeric" min={1} max={12} value={month} onChange={(e) => setMonth(Number(e.target.value) || 1)}
              className="w-14 text-right border border-[color:var(--line)] rounded px-2 py-1.5 outline-none" />
            월
            <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} type="number" inputMode="numeric" min={1} max={31} value={day} onChange={(e) => setDay(Number(e.target.value) || 1)}
              className="w-14 text-right border border-[color:var(--line)] rounded px-2 py-1.5 outline-none" />
            일
          </div>
        )}
        {mode === "custom" && (
          <div className="mb-4">
            <div className="flex items-center gap-1.5 text-sm mb-2">
              <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} type="number" inputMode="numeric" min={2} max={60} value={intervalN} onChange={(e) => setIntervalN(Number(e.target.value) || 2)}
                className="w-14 text-right border border-[color:var(--line)] rounded px-2 py-1.5 outline-none" />
              개월마다
            </div>
            <div className="flex items-center justify-between text-sm border border-[color:var(--line)] rounded-xl px-3.5 py-2">
              <span className="text-[color:var(--sub)]">기준 결제일</span>
              <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} type="date" value={customDate} onChange={(e) => setCustomDate(e.target.value)} className="text-right outline-none" />
            </div>
          </div>
        )}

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
            <div className="mb-4">
              <ChipSelect options={cards.map((c) => ({ id: c.id!, label: c.name, icon: "credit-card" }))}
                isActive={(id) => id === cardId} onPick={(id) => setCardId((cur) => (cur === id ? undefined : id))} />
            </div>
          </>
        )}

    </BottomSheet>
  );
}
