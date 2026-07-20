import { useNavigate } from "react-router-dom";
import { useCards, useTransactions } from "../hooks/useLiveData";
import { updateTransaction } from "../lib/db";
import { cardBill } from "../lib/billing";
import { Settlement } from "../types";

const NEXT: Record<Settlement, Settlement> = { pending: "prefunded", prefunded: "paid", paid: "pending" };
const LABEL: Record<Settlement, string> = { pending: "미정", prefunded: "선입금", paid: "바로결제" };

export default function Cards() {
  const nav = useNavigate();
  const cards = useCards();
  const txs = useTransactions();
  const today = new Date();

  return (
    <div className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <button aria-label="뒤로" onClick={() => nav(-1)}><i className="ti ti-arrow-left text-neutral-500" aria-hidden="true" /></button>
        <span className="text-[15px] font-medium">카드</span>
      </div>

      {cards.length === 0 && <p className="text-sm text-neutral-400 mt-4">설정에서 카드를 추가해보세요.</p>}

      {cards.map((c) => {
        const bill = cardBill(c, txs, today);
        return (
          <div key={c.id} className="bg-white border border-neutral-200 rounded-xl p-4 mb-3">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-7 h-7 rounded-lg bg-[color:var(--bg-accent)] flex items-center justify-center">
                <i className="ti ti-credit-card text-[color:var(--accent)]" aria-hidden="true" />
              </div>
              <span className="text-sm font-medium">{c.name}</span>
              <span className="text-[11px] text-neutral-400">{c.type === "credit" ? "신용" : "체크"}</span>
              {c.isDefault && <span className="text-[10px] text-[color:var(--accent)] bg-[color:var(--bg-accent)] rounded-full px-2 py-0.5 ml-auto">기본</span>}
            </div>
            <div className="flex justify-between text-xs mb-1.5"><span className="text-neutral-500">이번 달 사용액</span><span className="font-medium">{bill.monthlyUsage.toLocaleString()}</span></div>
            {c.type === "credit" && (
              <>
                <div className="flex justify-between text-xs mb-1.5"><span className="text-neutral-500">다음 결제예정</span><span className="font-medium">{bill.nextPaymentDate ?? "-"} · {bill.billAmount.toLocaleString()}</span></div>
                <div className="flex justify-between text-xs"><span className="text-neutral-500">통장에 더 넣을 돈</span><span className="font-medium text-[color:var(--accent)]">{bill.needToDeposit.toLocaleString()}</span></div>
              </>
            )}
          </div>
        );
      })}

      {cards.some((c) => c.type === "credit") && (
        <div className="bg-white border border-neutral-200 rounded-xl p-4 mt-1">
          <p className="text-[13px] text-neutral-500 mb-2">신용카드 지출 정산 (탭해서 상태 변경)</p>
          {txs.filter((t) => t.cardId && cards.find((c) => c.id === t.cardId)?.type === "credit").map((t) => (
            <div key={t.id} className="flex items-center gap-2 py-1.5 text-xs">
              <span className="flex-1">{t.date.slice(5)} {t.description || t.category}</span>
              <span className="text-neutral-500">{t.amount.toLocaleString()}</span>
              <button className="rounded-full px-2 py-1 bg-neutral-100"
                onClick={() => updateTransaction(t.id!, { settlement: NEXT[t.settlement ?? "pending"] })}>
                {LABEL[t.settlement ?? "pending"]}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
