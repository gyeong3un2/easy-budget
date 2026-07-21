import { useNavigate } from "react-router-dom";
import { useCards, useTransactions } from "../hooks/useLiveData";
import { updateTransaction, addCard, updateCard, deleteCard, getCurrentLedgerId } from "../lib/api";
import { cardBill } from "../lib/billing";
import { Settlement } from "../types";
import Header from "../components/Header";

const SETTLEMENTS: Settlement[] = ["pending", "prefunded", "paid"];
const LABEL: Record<Settlement, string> = { pending: "미정", prefunded: "선입금", paid: "바로결제" };

export default function Cards() {
  const nav = useNavigate();
  const cards = useCards();
  const txs = useTransactions();
  const today = new Date();

  async function add() {
    const name = prompt("카드 이름");
    const lid = getCurrentLedgerId();
    if (name && lid) {
      addCard({ ledgerId: lid, name, type: "credit", color: "blue", isDefault: cards.length === 0, paymentDay: 1, cycleStartDay: 1, paymentMonthOffset: 1 });
    }
  }

  return (
    <>
      <Header
        title="카드"
        onBack={() => nav(-1)}
        right={
          <button className="text-xs text-[color:var(--accent)] flex items-center gap-1" onClick={add}>
            <i className="ti ti-plus text-sm" aria-hidden="true" /> 카드 추가
          </button>
        }
      />
      <div className="p-4">
      {cards.length === 0 && <p className="text-sm text-neutral-400 mt-4">위 "카드 추가"로 카드를 등록해보세요.</p>}

      {cards.map((c) => {
        const bill = cardBill(c, txs, today);
        return (
          <div key={c.id} className="bg-white border border-neutral-200 rounded-xl p-4 mb-3">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-7 h-7 rounded-lg bg-[color:var(--bg-accent)] flex items-center justify-center">
                <i className="ti ti-credit-card text-[color:var(--accent)]" aria-hidden="true" />
              </div>
              <span className="text-sm font-medium">{c.name}</span>
              {c.isDefault && <span className="text-[10px] text-[color:var(--accent)] bg-[color:var(--bg-accent)] rounded-full px-2 py-0.5">기본</span>}
              <button aria-label="삭제" className="ml-auto" onClick={() => { if (confirm(`'${c.name}' 카드를 삭제할까요?`)) deleteCard(c.id!); }}>
                <i className="ti ti-trash text-neutral-300" aria-hidden="true" />
              </button>
            </div>

            <div className="flex justify-between text-xs mb-1.5"><span className="text-neutral-500">이번 달 사용액</span><span className="font-medium">{bill.monthlyUsage.toLocaleString()}</span></div>
            {c.type === "credit" && (
              <>
                <div className="flex justify-between text-xs mb-1.5"><span className="text-neutral-500">다음 결제예정</span><span className="font-medium">{bill.nextPaymentDate ?? "-"} · {bill.billAmount.toLocaleString()}</span></div>
                <div className="flex justify-between text-xs mb-3"><span className="text-neutral-500">통장에 더 넣을 돈</span><span className="font-medium text-[color:var(--accent)]">{bill.needToDeposit.toLocaleString()}</span></div>
              </>
            )}

            <div className="flex items-center gap-3 pt-2 border-t border-neutral-100 text-xs text-neutral-500">
              <select value={c.type} onChange={(e) => updateCard(c.id!, c.ledgerId, { type: e.target.value as "credit" | "check" })} className="text-xs">
                <option value="credit">신용</option>
                <option value="check">체크</option>
              </select>
              <label className="flex items-center gap-1"><input type="checkbox" checked={c.isDefault} onChange={() => updateCard(c.id!, c.ledgerId, { isDefault: true })} />기본</label>
            </div>
            {c.type === "credit" && (
              <div className="flex items-center gap-2 mt-2 text-xs text-neutral-500">
                결제일<input type="number" min={1} max={31} defaultValue={c.paymentDay} className="w-12 border border-neutral-200 rounded px-1" onBlur={(e) => updateCard(c.id!, c.ledgerId, { paymentDay: Number(e.target.value) })} />
                시작일<input type="number" min={1} max={31} defaultValue={c.cycleStartDay} className="w-12 border border-neutral-200 rounded px-1" onBlur={(e) => updateCard(c.id!, c.ledgerId, { cycleStartDay: Number(e.target.value) })} />
                +월<input type="number" min={0} max={2} defaultValue={c.paymentMonthOffset} className="w-10 border border-neutral-200 rounded px-1" onBlur={(e) => updateCard(c.id!, c.ledgerId, { paymentMonthOffset: Number(e.target.value) })} />
              </div>
            )}
          </div>
        );
      })}

      {cards.some((c) => c.type === "credit") && (
        <div className="bg-white border border-neutral-200 rounded-xl p-4 mt-1">
          <p className="text-[13px] text-neutral-500 mb-3">신용카드 지출 정산</p>
          {txs.filter((t) => t.cardId && cards.find((c) => c.id === t.cardId)?.type === "credit").map((t) => (
            <div key={t.id} className="py-2 border-b border-neutral-100 last:border-0">
              <div className="flex items-center gap-2 text-xs mb-1.5">
                <span className="flex-1">{t.date.slice(5)} {t.description || t.category}</span>
                <span className="text-neutral-500 font-medium">{t.amount.toLocaleString()}</span>
              </div>
              <div className="flex gap-1 bg-neutral-100 rounded-full p-0.5">
                {SETTLEMENTS.map((s) => {
                  const on = (t.settlement ?? "pending") === s;
                  return (
                    <button key={s} onClick={() => updateTransaction(t.id!, { settlement: s })}
                      className={`flex-1 text-[11px] py-1 rounded-full ${on ? "bg-white font-medium text-[color:var(--accent)]" : "text-neutral-400"}`}>
                      {LABEL[s]}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      </div>
    </>
  );
}
