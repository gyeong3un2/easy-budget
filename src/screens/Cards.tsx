import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCards, useTransactions, useIsOwner } from "../hooks/useLiveData";
import { updateTransaction, addCard, updateCard, deleteCard, getCurrentLedgerId } from "../lib/api";
import { cardBill } from "../lib/billing";
import { Card, Settlement, Transaction } from "../types";
import Header from "../components/Header";
import { errorMessage } from "../lib/errors";
import TxDetailSheet from "../components/TxDetailSheet";
import SlideToggle from "../components/SlideToggle";

const SETTLE_LABEL: Record<Settlement, string> = { pending: "결제 예정", prefunded: "넣어둠", paid: "선결제" };
const SETTLE_DOT: Record<Settlement, string> = { pending: "bg-neutral-300", prefunded: "bg-[color:var(--accent)]", paid: "bg-green-500" };
const md = (iso: string | null) => (iso ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : "-");
const CARD_GRAD: Record<string, string> = {
  blue: "linear-gradient(135deg,#3b82f6,#1e5fd0)", green: "linear-gradient(135deg,#10b981,#047857)",
  teal: "linear-gradient(135deg,#14b8a6,#0f766e)", red: "linear-gradient(135deg,#fb5566,#d62839)",
  amber: "linear-gradient(135deg,#f59e0b,#b45309)", orange: "linear-gradient(135deg,#f97316,#c2410c)",
  purple: "linear-gradient(135deg,#8b5cf6,#6d28d9)", indigo: "linear-gradient(135deg,#6366f1,#4338ca)",
  pink: "linear-gradient(135deg,#ec4899,#be185d)", cyan: "linear-gradient(135deg,#06b6d4,#0e7490)",
  coral: "linear-gradient(135deg,#ff7a59,#e64a19)", gray: "linear-gradient(135deg,#64748b,#334155)",
};
const cardGrad = (color: string) => CARD_GRAD[color] ?? CARD_GRAD.gray;

export default function Cards() {
  const nav = useNavigate();
  const cards = useCards();
  const txs = useTransactions();
  const today = new Date();
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);
  const isOwner = useIsOwner();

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
        right={isOwner ? (
          <button className="text-xs text-[color:var(--accent)] flex items-center gap-1" onClick={add}>
            <i className="ti ti-plus text-sm" aria-hidden="true" /> 카드 추가
          </button>
        ) : undefined}
      />
      <div className="p-4">
        {cards.length === 0 && <p className="text-sm text-[color:var(--sub)] mt-4">위 "카드 추가"로 카드를 등록해보세요.</p>}

        {[...cards]
          .sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
          .map((c) => (
            <CardItem key={c.id} card={c} txs={txs} today={today} onDetail={setDetailTx} canEdit={isOwner} />
          ))}
      </div>

      {detailTx && <TxDetailSheet tx={detailTx} onClose={() => setDetailTx(null)} />}
    </>
  );
}

function CardItem({ card: c, txs, today, onDetail, canEdit }: { card: Card; txs: Transaction[]; today: Date; onDetail: (t: Transaction) => void; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [depositEdit, setDepositEdit] = useState<string | null>(null);
  const bill = cardBill(c, txs, today);
  const amountMode = (c.settleMode ?? "item") === "amount";
  const grad = cardGrad(c.color);

  if (editing) {
    return (
      <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] shadow-card p-4 mb-3">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-medium">카드 정보 수정</span>
          <button aria-label="닫기" onClick={() => setEditing(false)}>
            <i className="ti ti-x text-[color:var(--sub)] text-lg" aria-hidden="true" />
          </button>
        </div>

        <label className="block text-xs text-[color:var(--sub)] mb-1">이름</label>
        <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} defaultValue={c.name} placeholder="카드 이름"
          className="w-full border border-[color:var(--line)] rounded-lg px-3 py-2 text-sm mb-3 outline-none focus:border-[color:var(--accent)]"
          onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== c.name) updateCard(c.id!, c.ledgerId, { name: v }); }} />

        <label className="block text-xs text-[color:var(--sub)] mb-1">결제 통장 / 은행</label>
        <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} defaultValue={c.bankAccount ?? ""} placeholder="예: 농협"
          className="w-full border border-[color:var(--line)] rounded-lg px-3 py-2 text-sm mb-3 outline-none focus:border-[color:var(--accent)]"
          onBlur={(e) => updateCard(c.id!, c.ledgerId, { bankAccount: e.target.value.trim() })} />

        <label className="block text-xs text-[color:var(--sub)] mb-1">종류</label>
        <div className="mb-3">
          <SlideToggle rounded="md" textClass="text-[13px]" value={c.type}
            onChange={(t) => updateCard(c.id!, c.ledgerId, { type: t })}
            options={[{ key: "credit", label: "신용" }, { key: "check", label: "체크" }]} />
        </div>

        {c.type === "credit" && (
          <>
            <label className="block text-xs text-[color:var(--sub)] mb-1">결제 주기</label>
            <div className="flex gap-2 mb-3">
              {([
                ["결제일", c.paymentDay, "paymentDay", 1, 31],
                ["시작일", c.cycleStartDay, "cycleStartDay", 1, 31],
                ["+개월", c.paymentMonthOffset, "paymentMonthOffset", 0, 2],
              ] as const).map(([label, val, key, min, max]) => (
                <div key={key} className="flex-1">
                  <div className="text-[11px] text-[color:var(--sub)] mb-1">{label}</div>
                  <input autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} type="number" min={min} max={max} defaultValue={val}
                    className="w-full border border-[color:var(--line)] rounded-lg px-2 py-1.5 text-sm text-center outline-none focus:border-[color:var(--accent)]"
                    onBlur={(e) => updateCard(c.id!, c.ledgerId, { [key]: Number(e.target.value) })} />
                </div>
              ))}
            </div>

            <label className="block text-xs text-[color:var(--sub)] mb-1">정산 방식</label>
            <div className="mb-1">
              <SlideToggle rounded="md" textClass="text-[13px]" value={c.settleMode ?? "item"}
                onChange={(m) => updateCard(c.id!, c.ledgerId, { settleMode: m })}
                options={[{ key: "item", label: "건별" }, { key: "amount", label: "금액" }]} />
            </div>
            <p className="text-[11px] text-[color:var(--sub)] mb-3">
              {(c.settleMode ?? "item") === "amount" ? "통장에 넣어둔 금액만 입력해 남은 금액을 계산해요." : "거래마다 넣어둠·선결제를 따로 표시해요(정확)."}
            </p>
          </>
        )}

        <button onClick={() => { if (!c.isDefault) updateCard(c.id!, c.ledgerId, { isDefault: true }); }}
          className="w-full flex items-center justify-between border border-[color:var(--line)] rounded-lg px-3 py-2.5 mb-4">
          <span className="flex items-center gap-1.5 text-[13px]">
            <i className="ti ti-star text-[color:var(--accent)] text-base" aria-hidden="true" /> 기본 카드로 설정
          </span>
          <span className={`w-9 h-5 rounded-full relative transition-colors ${c.isDefault ? "bg-[color:var(--accent)]" : "bg-neutral-300"}`}>
            <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-[color:var(--card)] transition-all ${c.isDefault ? "right-0.5" : "left-0.5"}`} />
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
    <div className="rounded-[18px] shadow-card mb-3 overflow-hidden border border-[color:var(--line)]">
      {/* 그라데이션 배너 */}
      <div className="p-4 text-white" style={{ background: grad }}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[15px] font-bold truncate">{c.name}</span>
              {c.isDefault && (
                <span className="flex items-center gap-0.5 text-[10px] bg-white/25 rounded-full px-1.5 py-0.5 shrink-0">
                  <i className="ti ti-star-filled text-[10px]" aria-hidden="true" /> 기본
                </span>
              )}
            </div>
            <p className="text-[11px] text-white/80 mt-0.5 truncate">{[c.bankAccount, c.type === "credit" ? "신용" : "체크"].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <i className="ti ti-credit-card text-lg text-white/70" aria-hidden="true" />
            {canEdit && (
              <div className="relative">
                <button aria-label="더보기" onClick={() => setMenuOpen((v) => !v)}>
                  <i className="ti ti-dots-vertical text-lg text-white/90" aria-hidden="true" />
                </button>
                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                    <div className="absolute right-0 top-full mt-1 z-20 bg-[color:var(--card)] border border-[color:var(--line)] rounded-lg shadow-lg py-1 w-28">
                      <button onClick={() => { setEditing(true); setMenuOpen(false); }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[color:var(--ink)]">
                        <i className="ti ti-edit text-sm" aria-hidden="true" /> 수정
                      </button>
                      <button onClick={() => { setMenuOpen(false); if (confirm(`'${c.name}' 카드를 삭제할까요?`)) deleteCard(c.id!); }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-xs text-red-500">
                        <i className="ti ti-trash text-sm" aria-hidden="true" /> 삭제
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {c.type === "credit" ? (
          <div className="mt-5">
            <p className="text-[11px] text-white/80">다음 결제 {md(bill.nextPaymentDate)} · 이번 달 {bill.monthlyUsage.toLocaleString()}</p>
            <p className="text-[26px] font-extrabold tabular-nums leading-tight mt-0.5">{bill.billAmount.toLocaleString()}<span className="text-sm text-white/80 ml-0.5">원</span></p>
          </div>
        ) : (
          <div className="mt-5 flex items-baseline justify-between">
            <span className="text-[11px] text-white/80">이번 달 사용액</span>
            <span className="text-[22px] font-extrabold tabular-nums">{bill.monthlyUsage.toLocaleString()}<span className="text-sm text-white/80 ml-0.5">원</span></span>
          </div>
        )}
      </div>

      {/* 기능부 (신용카드 전용): 통장 상태·정산 */}
      {c.type === "credit" && (
        <div className="bg-[color:var(--card)] p-4">
          {bill.needToDeposit > 0 ? (
            <div className="flex items-center justify-between bg-[color:var(--bg-accent)] rounded-xl px-3 py-2.5">
              <span className="text-xs text-[color:var(--accent)]">통장에 더 넣을 돈</span>
              <span className="text-sm font-bold text-[color:var(--accent)] tabular-nums">{bill.needToDeposit.toLocaleString()}</span>
            </div>
          ) : bill.billAmount > 0 ? (
            <div className="flex items-center gap-1.5 bg-green-50 rounded-xl px-3 py-2.5 text-xs text-green-600">
              <i className="ti ti-check text-sm" aria-hidden="true" /> 통장 준비 완료
            </div>
          ) : (
            <p className="text-xs text-[color:var(--faint)] text-center py-1">이번 달 청구 없음</p>
          )}

          {amountMode ? (
            bill.billAmount > 0 && (
              <div className="flex items-center justify-between gap-2 mt-3">
                <span className="text-[11px] text-[color:var(--sub)] shrink-0">통장에 넣어둔 금액</span>
                <div className="flex items-center gap-1">
                  <input inputMode="numeric" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
                    value={depositEdit ?? (bill.deposited ? bill.deposited.toLocaleString() : "")} placeholder="0"
                    onChange={(e) => { const d = e.target.value.replace(/[^0-9]/g, ""); setDepositEdit(d ? Number(d).toLocaleString() : ""); }}
                    onBlur={() => {
                      const n = Number((depositEdit ?? "").replace(/[^0-9]/g, "")) || 0;
                      if (depositEdit !== null && n !== bill.deposited && bill.cycleKey) updateCard(c.id!, c.ledgerId, { prepaidAmount: n, prepaidCycle: bill.cycleKey });
                      setDepositEdit(null);
                    }}
                    className="w-28 text-right text-sm border border-[color:var(--line)] rounded-lg px-2.5 py-1.5 outline-none focus:border-[color:var(--accent)] tabular-nums" />
                  <span className="text-xs text-[color:var(--sub)]">원</span>
                </div>
              </div>
            )
          ) : bill.items.length > 0 && (
            <>
              <button onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}
                className="w-full flex items-center justify-center gap-1 text-[11px] text-[color:var(--sub)] py-1 mt-1">
                <i className="ti ti-chevron-down text-sm transition-transform duration-300 ease-out" style={{ transform: expanded ? "rotate(180deg)" : "none" }} aria-hidden="true" /> 건별 조정 ({bill.items.length}건)
              </button>
              <div className="grid transition-[grid-template-rows] duration-300 ease-out" style={{ gridTemplateRows: expanded ? "1fr" : "0fr" }}>
                <div className="overflow-hidden min-h-0">
                  {bill.items.map((t) => {
                    const s = (t.settlement ?? "pending") as Settlement;
                    return (
                      <div key={t.id} className="flex items-center gap-2 py-1.5 border-t border-[color:var(--line)] text-xs">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${SETTLE_DOT[s]}`} />
                        <button className="flex-1 text-left min-w-0 truncate" onClick={() => onDetail(t)}>{t.date.slice(5)} {t.description || t.category}</button>
                        <span className="font-medium">{t.amount.toLocaleString()}</span>
                        <select value={s} onChange={(e) => updateTransaction(t.id!, { settlement: e.target.value as Settlement }).catch((err) => window.alert(errorMessage(err)))}
                          className="text-[11px] border border-[color:var(--line)] rounded px-1 py-0.5 text-[color:var(--sub)]">
                          {(["pending", "prefunded", "paid"] as Settlement[]).map((v) => <option key={v} value={v}>{SETTLE_LABEL[v]}</option>)}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
