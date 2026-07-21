import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCards, useTransactions } from "../hooks/useLiveData";
import { updateTransaction, addCard, updateCard, deleteCard, getCurrentLedgerId } from "../lib/api";
import { cardBill } from "../lib/billing";
import { Settlement, Transaction } from "../types";
import Header from "../components/Header";
import InlineEdit from "../components/InlineEdit";
import QuickAddSheet from "../components/QuickAddSheet";

const SETTLE_LABEL: Record<Settlement, string> = { pending: "결제 예정", prefunded: "넣어둠", paid: "선결제" };
const SETTLE_DOT: Record<Settlement, string> = { pending: "bg-neutral-300", prefunded: "bg-[color:var(--accent)]", paid: "bg-green-500" };

export default function Cards() {
  const nav = useNavigate();
  const cards = useCards();
  const txs = useTransactions();
  const today = new Date();
  const [editTx, setEditTx] = useState<Transaction | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  async function add() {
    const name = prompt("카드 이름");
    const lid = getCurrentLedgerId();
    if (name && lid) {
      addCard({ ledgerId: lid, name, type: "credit", color: "blue", isDefault: cards.length === 0, paymentDay: 1, cycleStartDay: 1, paymentMonthOffset: 1 });
    }
  }

  // 이번 청구 창의 미정 건들을 전부 '넣어둠'으로 (= 통장에 돈 다 넣었다)
  async function markAllPrefunded(items: Transaction[]) {
    for (const t of items) {
      if ((t.settlement ?? "pending") === "pending") await updateTransaction(t.id!, { settlement: "prefunded" });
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
        const isOpen = expanded === c.id;
        return (
          <div key={c.id} className="bg-white border border-neutral-200 rounded-xl p-4 mb-3">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-7 h-7 rounded-lg bg-[color:var(--bg-accent)] flex items-center justify-center">
                <i className="ti ti-credit-card text-[color:var(--accent)]" aria-hidden="true" />
              </div>
              <span className="text-sm font-medium">{c.name}</span>
              {c.isDefault && <span className="text-[10px] text-[color:var(--accent)] bg-[color:var(--bg-accent)] rounded-full px-2 py-0.5">기본</span>}
              <button aria-label="삭제" className="ml-auto" onClick={() => { if (confirm(`'${c.name}' 카드를 삭제할까요?`)) deleteCard(c.id!); }}>
                <i className="ti ti-trash text-neutral-300" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-2 mb-3 text-xs text-neutral-500">
              <i className="ti ti-building-bank text-sm" aria-hidden="true" />
              <InlineEdit value={c.bankAccount ?? ""} placeholder="결제 통장/은행 입력"
                className="flex-1" onSave={(v) => updateCard(c.id!, c.ledgerId, { bankAccount: v })} />
            </div>

            <div className="flex justify-between text-xs mb-1.5"><span className="text-neutral-500">이번 달 사용액</span><span className="font-medium">{bill.monthlyUsage.toLocaleString()}</span></div>
            {c.type === "credit" && (
              <>
                <div className="flex justify-between text-xs mb-1.5"><span className="text-neutral-500">다음 결제예정</span><span className="font-medium">{bill.nextPaymentDate ?? "-"} · {bill.billAmount.toLocaleString()}</span></div>
                <div className="flex justify-between text-xs mb-2"><span className="text-neutral-500">통장에 더 넣을 돈</span><span className="font-medium text-[color:var(--accent)]">{bill.needToDeposit.toLocaleString()}</span></div>
                {bill.needToDeposit > 0 && (
                  <button onClick={() => markAllPrefunded(bill.items)}
                    className="w-full flex items-center justify-center gap-1.5 bg-[color:var(--bg-accent)] text-[color:var(--accent)] rounded-lg py-2 text-xs font-medium mb-1">
                    <i className="ti ti-check text-sm" aria-hidden="true" /> 통장에 다 넣었어요 (전부 넣어둠 처리)
                  </button>
                )}
                {bill.items.length > 0 && (
                  <button onClick={() => setExpanded(isOpen ? null : c.id!)}
                    className="w-full flex items-center justify-center gap-1 text-[11px] text-neutral-400 py-1.5">
                    <i className={`ti ti-chevron-${isOpen ? "up" : "down"} text-sm`} aria-hidden="true" /> 건별 조정 ({bill.items.length}건)
                  </button>
                )}
                {isOpen && bill.items.map((t) => {
                  const s = (t.settlement ?? "pending") as Settlement;
                  return (
                    <div key={t.id} className="flex items-center gap-2 py-1.5 border-t border-neutral-100 text-xs">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${SETTLE_DOT[s]}`} />
                      <button className="flex-1 text-left min-w-0 truncate" onClick={() => setEditTx(t)}>{t.date.slice(5)} {t.description || t.category}</button>
                      <span className="font-medium">{t.amount.toLocaleString()}</span>
                      <select value={s} onChange={(e) => updateTransaction(t.id!, { settlement: e.target.value as Settlement })}
                        className="text-[11px] border border-neutral-200 rounded px-1 py-0.5 text-neutral-600">
                        {(["pending", "prefunded", "paid"] as Settlement[]).map((v) => <option key={v} value={v}>{SETTLE_LABEL[v]}</option>)}
                      </select>
                    </div>
                  );
                })}
              </>
            )}

            <div className="flex items-center gap-3 pt-2 mt-2 border-t border-neutral-100 text-xs text-neutral-500">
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
      </div>

      {editTx && <QuickAddSheet editTx={editTx} onClose={() => setEditTx(null)} />}
    </>
  );
}
