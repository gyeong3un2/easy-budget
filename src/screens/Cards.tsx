import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCards, useTransactions } from "../hooks/useLiveData";
import { updateTransaction, addCard, updateCard, deleteCard, getCurrentLedgerId } from "../lib/api";
import { cardBill } from "../lib/billing";
import { Card, Settlement, Transaction } from "../types";
import Header from "../components/Header";
import TxDetailSheet from "../components/TxDetailSheet";
import SlideToggle from "../components/SlideToggle";

const SETTLE_LABEL: Record<Settlement, string> = { pending: "결제 예정", prefunded: "넣어둠", paid: "선결제" };
const SETTLE_DOT: Record<Settlement, string> = { pending: "bg-neutral-300", prefunded: "bg-[color:var(--accent)]", paid: "bg-green-500" };
const md = (iso: string | null) => (iso ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : "-");

export default function Cards() {
  const nav = useNavigate();
  const cards = useCards();
  const txs = useTransactions();
  const today = new Date();
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);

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

        {[...cards]
          .sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
          .map((c) => (
            <CardItem key={c.id} card={c} txs={txs} today={today} onDetail={setDetailTx} />
          ))}
      </div>

      {detailTx && <TxDetailSheet tx={detailTx} onClose={() => setDetailTx(null)} />}
    </>
  );
}

function CardItem({ card: c, txs, today, onDetail }: { card: Card; txs: Transaction[]; today: Date; onDetail: (t: Transaction) => void }) {
  const [editing, setEditing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const bill = cardBill(c, txs, today);

  if (editing) {
    return (
      <div className="bg-white border border-neutral-200 rounded-xl p-4 mb-3">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-medium">카드 정보 수정</span>
          <button aria-label="닫기" onClick={() => setEditing(false)}>
            <i className="ti ti-x text-neutral-400 text-lg" aria-hidden="true" />
          </button>
        </div>

        <label className="block text-xs text-neutral-500 mb-1">이름</label>
        <input defaultValue={c.name} placeholder="카드 이름"
          className="w-full border border-neutral-200 rounded-lg px-3 py-2 text-sm mb-3 outline-none focus:border-[color:var(--accent)]"
          onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== c.name) updateCard(c.id!, c.ledgerId, { name: v }); }} />

        <label className="block text-xs text-neutral-500 mb-1">결제 통장 / 은행</label>
        <input defaultValue={c.bankAccount ?? ""} placeholder="예: 농협"
          className="w-full border border-neutral-200 rounded-lg px-3 py-2 text-sm mb-3 outline-none focus:border-[color:var(--accent)]"
          onBlur={(e) => updateCard(c.id!, c.ledgerId, { bankAccount: e.target.value.trim() })} />

        <label className="block text-xs text-neutral-500 mb-1">종류</label>
        <div className="mb-3">
          <SlideToggle rounded="md" textClass="text-[13px]" value={c.type}
            onChange={(t) => updateCard(c.id!, c.ledgerId, { type: t })}
            options={[{ key: "credit", label: "신용" }, { key: "check", label: "체크" }]} />
        </div>

        {c.type === "credit" && (
          <>
            <label className="block text-xs text-neutral-500 mb-1">결제 주기</label>
            <div className="flex gap-2 mb-3">
              {([
                ["결제일", c.paymentDay, "paymentDay", 1, 31],
                ["시작일", c.cycleStartDay, "cycleStartDay", 1, 31],
                ["+개월", c.paymentMonthOffset, "paymentMonthOffset", 0, 2],
              ] as const).map(([label, val, key, min, max]) => (
                <div key={key} className="flex-1">
                  <div className="text-[11px] text-neutral-400 mb-1">{label}</div>
                  <input type="number" min={min} max={max} defaultValue={val}
                    className="w-full border border-neutral-200 rounded-lg px-2 py-1.5 text-sm text-center outline-none focus:border-[color:var(--accent)]"
                    onBlur={(e) => updateCard(c.id!, c.ledgerId, { [key]: Number(e.target.value) })} />
                </div>
              ))}
            </div>
          </>
        )}

        <button onClick={() => { if (!c.isDefault) updateCard(c.id!, c.ledgerId, { isDefault: true }); }}
          className="w-full flex items-center justify-between border border-neutral-200 rounded-lg px-3 py-2.5 mb-4">
          <span className="flex items-center gap-1.5 text-[13px]">
            <i className="ti ti-star text-[color:var(--accent)] text-base" aria-hidden="true" /> 기본 카드로 설정
          </span>
          <span className={`w-9 h-5 rounded-full relative transition-colors ${c.isDefault ? "bg-[color:var(--accent)]" : "bg-neutral-300"}`}>
            <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${c.isDefault ? "right-0.5" : "left-0.5"}`} />
          </span>
        </button>

        <button onClick={() => setEditing(false)}
          className="w-full bg-[color:var(--accent)] text-white rounded-lg py-2.5 text-sm font-medium">
          완료
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white border border-neutral-200 rounded-xl p-4 mb-3">
      <div className="flex items-start gap-2.5 mb-3">
        <div className="w-9 h-9 rounded-lg bg-[color:var(--bg-accent)] flex items-center justify-center shrink-0">
          <i className="ti ti-credit-card text-[color:var(--accent)] text-lg" aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-medium truncate">{c.name}</span>
            {c.isDefault && (
              <span className="flex items-center gap-0.5 text-[10px] text-[color:var(--accent)] bg-[color:var(--bg-accent)] rounded-full px-1.5 py-0.5 shrink-0">
                <i className="ti ti-star-filled text-[10px]" aria-hidden="true" /> 기본
              </span>
            )}
          </div>
          <p className="text-xs text-neutral-500 mt-0.5 truncate">
            {[c.bankAccount, c.type === "credit" ? "신용" : "체크"].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="relative shrink-0">
          <button aria-label="더보기" onClick={() => setMenuOpen((v) => !v)}>
            <i className="ti ti-dots-vertical text-neutral-400 text-lg" aria-hidden="true" />
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 top-full mt-1 z-20 bg-white border border-neutral-200 rounded-lg shadow-lg py-1 w-28">
                <button onClick={() => { setEditing(true); setMenuOpen(false); }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-neutral-700 hover:bg-neutral-50">
                  <i className="ti ti-edit text-sm" aria-hidden="true" /> 수정
                </button>
                <button onClick={() => { setMenuOpen(false); if (confirm(`'${c.name}' 카드를 삭제할까요?`)) deleteCard(c.id!); }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-red-500 hover:bg-neutral-50">
                  <i className="ti ti-trash text-sm" aria-hidden="true" /> 삭제
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {c.type === "credit" ? (
        <>
          <div className="flex items-baseline justify-between mb-0.5">
            <span className="text-xs text-neutral-500">다음 결제 · {md(bill.nextPaymentDate)}</span>
            <span className="text-[11px] text-neutral-400">이번 달 {bill.monthlyUsage.toLocaleString()}</span>
          </div>
          <p className="text-2xl font-medium tracking-tight tabular-nums mb-2.5">
            {bill.billAmount.toLocaleString()}<span className="text-sm text-neutral-400 ml-0.5">원</span>
          </p>

          {bill.needToDeposit > 0 ? (
            <div className="flex items-center justify-between bg-[color:var(--bg-accent)] rounded-lg px-3 py-2 mb-2.5">
              <span className="text-xs text-[color:var(--accent)]">통장에 더 넣을 돈</span>
              <span className="text-sm font-medium text-[color:var(--accent)] tabular-nums">{bill.needToDeposit.toLocaleString()}</span>
            </div>
          ) : bill.billAmount > 0 ? (
            <div className="flex items-center gap-1.5 bg-green-50 rounded-lg px-3 py-2 mb-2.5 text-xs text-green-600">
              <i className="ti ti-check text-sm" aria-hidden="true" /> 통장 준비 완료
            </div>
          ) : null}

          {bill.items.length > 0 && (
            <button onClick={() => setExpanded((v) => !v)}
              className="w-full flex items-center justify-center gap-1 text-[11px] text-neutral-400 py-1">
              <i className={`ti ti-chevron-${expanded ? "up" : "down"} text-sm`} aria-hidden="true" /> 건별 조정 ({bill.items.length}건)
            </button>
          )}
          {expanded && bill.items.map((t) => {
            const s = (t.settlement ?? "pending") as Settlement;
            return (
              <div key={t.id} className="flex items-center gap-2 py-1.5 border-t border-neutral-100 text-xs">
                <span className={`w-2 h-2 rounded-full shrink-0 ${SETTLE_DOT[s]}`} />
                <button className="flex-1 text-left min-w-0 truncate" onClick={() => onDetail(t)}>{t.date.slice(5)} {t.description || t.category}</button>
                <span className="font-medium">{t.amount.toLocaleString()}</span>
                <select value={s} onChange={(e) => updateTransaction(t.id!, { settlement: e.target.value as Settlement })}
                  className="text-[11px] border border-neutral-200 rounded px-1 py-0.5 text-neutral-600">
                  {(["pending", "prefunded", "paid"] as Settlement[]).map((v) => <option key={v} value={v}>{SETTLE_LABEL[v]}</option>)}
                </select>
              </div>
            );
          })}
        </>
      ) : (
        <div className="flex items-baseline justify-between">
          <span className="text-xs text-neutral-500">이번 달 사용액</span>
          <span className="text-lg font-medium tabular-nums">{bill.monthlyUsage.toLocaleString()}<span className="text-sm text-neutral-400 ml-0.5">원</span></span>
        </div>
      )}
    </div>
  );
}
